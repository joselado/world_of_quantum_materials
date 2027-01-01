import Phaser from 'phaser';
import { blend } from '../../../../art/colors';
import { LANE_PX } from '../../../../art/perspective';
import { fillConvex } from '../../../../art/shapes';
import { invariantOfTint } from '../../../../world/generators/world3';
import { TILE_SCALE } from '../../projection';
import { growsIn, outOfFrame, standingPoint } from '../standing';
import type { AccentTile } from '../types';

// 'deadFloor' (the Winding Borders, world 3): the bulk either side of the lit
// seam the player walks -- fields of loose boulders, dead, jammed and
// motionless, a step below it.
//
// **This surround exists to be unmistakably unwalkable**, and that is a
// measured requirement rather than a stylistic one. Drawn as a flat wash with
// a faint speckle it read at a local contrast of 0.03 against 0.8-2.1 for
// every other world's impassable ground, which is to say it had no surface at
// all, and a surface-less expanse reads as another kind of floor rather than
// as somewhere you cannot go. Scree is what fixes that: talus is the one
// terrain a human body refuses before the mind is consulted.
//
// What actually delivers the contrast is the **cast shadow**, not the rock.
// Every piece has a lit top pulled toward the light end of its domain's own
// tint, a side turned away, and a hard-edged shadow pulled toward black,
// thrown consistently to the right from a fixed afternoon sun. It is the hard
// boundary between those that the eye reads as relief.
//
// Three rules this must keep:
//
//  - **Blunt corners only, and no specular.** Sharp facets and glints are the
//    visual language of the crystals -- the player and every wild encounter is
//    one -- and of World 10's self-recutting terrain. Rock here is blunt.
//  - **Nothing animates.** Wind races across this world's sky while the ground
//    stays perfectly still, and that contradiction is the horror rather than
//    an oversight.
//  - **Rubble everywhere, including the trivial phase.** The proud slabs below
//    count a domain's invariant, and a domain with invariant 0 carries none of
//    them -- but it keeps its rubble. Letting the trivial phase go smooth
//    would quietly hand it back the "walkable floor" read this whole material
//    exists to remove.
//
// The domain tint arrives unblended (AccentTile.regionTint) because it carries
// information twice over: which bulk phase this is, and -- through
// world3.ts's invariantOfTint -- how many slabs stand proud of the rubble
// here. So the invariant survives having the colour drained, which a hue-only
// encoding would not.
const TILE_PX = TILE_SCALE * LANE_PX;

// The sun is high and from the upper left all through this world, so every
// shadow falls the same way. One light direction is what stops a field of
// broken rock from reading as noise.
// How far it reaches past a stone's foot, over the stone's height.
const SHADOW_REACH = 0.55;
const FALLBACK_TINT = 0x4a5550;

// Deterministic per-tile noise. The rubble must be the same rubble every frame
// -- see the "nothing animates" rule -- so every position, size and lean is a
// function of the tile's own coordinates and nothing else.
function hash(gx: number, gy: number, salt: number): number {
  const v = Math.sin(gx * 127.1 + gy * 311.7 + salt * 74.7) * 43758.5453;
  return v - Math.floor(v);
}

// One blunt piece of broken rock, half sunk in the ground: a top that catches the
// sun, the side under it that faces the camera, and the side turned away. Each
// piece has shoulders, a crest and a brow of its own (`seed`), so no two in sight
// are one stone twice. No corner of the outline is sharp -- points are the
// crystals' own language, since the player and every wild encounter is one -- and
// every face is convex and is filled as one (art/shapes.ts's fillConvex).
interface Rock {
  // Where its foot is on screen, and how wide and how tall it stands there.
  x: number;
  y: number;
  w: number;
  h: number;
  seed: (k: number) => number;
}
type Face = { x: number; y: number }[];
type Faces = Record<'top' | 'front' | 'away', Face>;
function rockFaces({ x, y, w, h, seed }: Rock): Faces {
  const at = (dx: number, dy: number) => ({ x: x + dx * w, y: y + dy * h });
  const lean = 0.24 * (seed(1) - 0.5);
  const left = at(-0.49 + 0.09 * seed(2), -0.14 - 0.2 * seed(3));
  const back = at(-0.24 + 0.12 * seed(4) + lean, -0.5 - 0.16 * seed(5));
  const ridge = at(0.1 + 0.16 * seed(6) + lean, -0.46 - 0.16 * seed(7));
  const right = at(0.4 + 0.07 * seed(8), -0.08 - 0.2 * seed(9));
  const brow = at(-0.02 + 0.18 * seed(10) + 0.5 * lean, 0.02 - 0.16 * seed(11));
  const foot = at(0.06 + 0.16 * seed(12), 0.42);
  return {
    top: [left, back, ridge, right, brow],
    front: [left, brow, foot, at(-0.32 + 0.1 * seed(13), 0.38), at(-0.53, 0.14)],
    away: [brow, right, at(0.52, 0.14), foot],
  };
}

// How far a piece is thrown off its tile's centre along the tile, in tiles on
// the ground: the rubble first, then the slabs standing proud of it.
const ROCK_THROW = 0.7;
const SLAB_THROW = 0.4;
// A rock's height over its width, for the rubble and for the slabs.
const ROCK_TALL = 0.5;
const SLAB_TALL = 1.3;
// A slab's width, and how far apart two of one tile stand, both in tiles:
// apart by more than the width, so that three of them side by side are three.
const SLAB_WIDTH = 0.23;
const SLAB_SPACING = 0.28;

// A piece as it lies on its tile, in tiles, and the size of the land it is still seen in
// (../standing.ts's growsIn), null for one that is there at every distance.
interface Piece {
  dLane: number;
  dNear: number;
  size: number;
  tall: number;
  upTo: 0 | 1 | null;
  salt: number;
}

// The pieces of a tile, kept, since both the stones and their shadows ask for them on every
// frame that draws them.
const KEPT_BEDS = 4000;
const beds = new Map<string, Piece[]>();
function bedOf(tile: AccentTile): Piece[] {
  const key = `${tile.gx},${tile.gy},${tile.regionTint}`;
  let bed = beds.get(key);
  if (!bed) {
    if (beds.size >= KEPT_BEDS) beds.clear();
    beds.set(key, (bed = piecesOf(tile)));
  }
  return bed;
}

function piecesOf({ gx, gy, regionTint }: AccentTile): Piece[] {
  // A stone to a tile, a few of them large and most of them small.
  const size = 0.2 + 0.4 * hash(gx, gy, 13) ** 1.5;
  const [across, along] = [(hash(gx, gy, 0) - 0.5) * 0.92, (hash(gx, gy, 7) - 0.5) * ROCK_THROW];
  const pieces: Piece[] = [{ dLane: across, dNear: along, size, tall: ROCK_TALL * (0.85 + 0.4 * hash(gx, gy, 21)), upTo: null, salt: 100 }];
  // What broke off it lies about it. The number of pieces varies with the tile, which is
  // what stops a field of rubble from falling into the grid it is drawn on, and a frame holds
  // far more distant tiles than near ones, so these are only there in the nearer sizes.
  const chips = Math.floor(hash(gx, gy, 3) * 2.6);
  for (let i = 0; i < chips; i++) {
    const side = hash(gx, gy, 30 + i) < 0.5 ? -1 : 1;
    const chip = 0.1 + 0.16 * hash(gx, gy, 33 + i);
    pieces.push({ dLane: across + side * (0.5 * size + (0.3 + 0.7 * hash(gx, gy, 36 + i)) * chip + 0.04), dNear: along + 0.36 * (hash(gx, gy, 39 + i) - 0.4), size: chip, tall: ROCK_TALL * 1.1, upTo: i ? 0 : 1, salt: 130 + 30 * i });
  }
  // The invariant, counted: one slab standing proud of the bed per unit of it,
  // taller than it is wide where the rubble lies flat, side by side across
  // the tile so that none hides another, and each with a height and a lean of its
  // own. A uniform lean would read as a magnetic order of its own, and the invariant
  // is unsigned anyway, so there is no direction here to point. They are there near
  // enough to be counted, since the whole point of the count is that it can be checked
  // against the neighbouring domain's.
  const invariant = invariantOfTint(regionTint ?? FALLBACK_TINT);
  for (let n = 0; n < invariant; n++) {
    pieces.push({
      dLane: (n - (invariant - 1) / 2) * SLAB_SPACING,
      dNear: (hash(gx, gy, 41) - 0.5) * SLAB_THROW + 0.16 * (hash(gx, gy, 44 + n) - 0.5),
      size: SLAB_WIDTH * (0.82 + 0.3 * hash(gx, gy, 51 + n)),
      tall: SLAB_TALL * (0.75 + 0.45 * hash(gx, gy, 54 + n)),
      upTo: 1,
      salt: 200 + 30 * n,
    });
  }
  return pieces.sort((a, b) => a.dNear - b.dNear);
}

// Every piece lies on one ground point of its own and is sized by that point's
// distance, so the bed moves on screen as the ground under it does, and the stone one
// sees far off is the stone one comes to.
function eachRock(tile: AccentTile, draw: (rock: Rock) => void) {
  if (tile.detail <= 0) return;
  for (const { dLane, dNear, size, tall, upTo, salt } of bedOf(tile)) {
    const grown = upTo === null ? 1 : growsIn(tile, upTo);
    if (grown <= 0) continue;
    // The whole rock on its own tile's ground: half its width either side.
    const at = standingPoint(tile, dLane, dNear, 0.5 * size);
    const w = size * grown * TILE_PX * at.scale;
    const h = w * tall;
    if (outOfFrame(at.x, w + SHADOW_REACH * h, at.y - h)) continue;
    draw({ x: at.x, y: at.y, w, h, seed: (k) => hash(tile.gx, tile.gy, salt + k) });
  }
}

export function castRubble(g: Phaser.GameObjects.Graphics, tile: AccentTile) {
  const { regionTint, haze, depth, detail } = tile;
  g.fillStyle(blend(blend(regionTint ?? FALLBACK_TINT, 0x000000, 0.62), haze, depth * 0.75), detail * 0.8);
  eachRock(tile, ({ x, y, w, h }) => {
    const reach = SHADOW_REACH * h;
    fillConvex(g, [
      { x: x - 0.4 * w, y: y + 0.3 * h },
      { x: x + 0.3 * w, y: y - 0.1 * h },
      { x: x + 0.6 * w + reach, y: y + 0.12 * h },
      { x: x + 0.5 * w + reach, y: y + 0.36 * h },
      { x: x + 0.12 * w, y: y + 0.5 * h },
    ]);
  });
}

// Every face comes off the domain's own tint, so the rubble states which phase it
// belongs to at the same time as it states that it cannot be walked on.
const LIGHTS: [keyof Faces, number, number][] = [
  ['away', 0x000000, 0.36],
  ['front', 0xffffff, 0.12],
  ['top', 0xfff4e0, 0.46],
];

export function drawRubble(g: Phaser.GameObjects.Graphics, tile: AccentTile) {
  const { regionTint, haze, depth, detail } = tile;
  const colors = LIGHTS.map(([, toward, share]) => blend(blend(regionTint ?? FALLBACK_TINT, toward, share), haze, depth * 0.75));
  eachRock(tile, (rock) => {
    const faces = rockFaces(rock);
    LIGHTS.forEach(([face], i) => {
      g.fillStyle(colors[i], detail);
      fillConvex(g, faces[face]);
    });
  });
}
