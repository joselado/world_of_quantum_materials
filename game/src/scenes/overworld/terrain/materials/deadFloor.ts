import Phaser from 'phaser';
import { blend } from '../../../../art/colors';
import { LANE_PX } from '../../../../art/perspective';
import { fillConvex } from '../../../../art/shapes';
import { invariantOfTint } from '../../../../world/generators/world3';
import { CANVAS_W } from '../../../../config/screen';
import { TILE_SCALE } from '../../projection';
import { outOfFrame, standingPoint } from '../standing';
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
//  - **Obtuse corners only, and no specular.** Sharp facets and glints are the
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

// One blunt piece of broken rock, seated in the ground: a top that catches the
// sun, the side under it that faces the camera, and the side turned away. The
// top is a flat-ish facet with one shoulder higher than the other, skewed by
// its own lean. `tall` is its height over its width: low for the rubble,
// upright for the slabs that count the invariant. Every corner of the outline
// is obtuse -- points are the crystals' own language, since the player and
// every wild encounter is one -- and every face is convex and is filled as one
// (art/shapes.ts's fillConvex).
type Face = { x: number; y: number }[];
interface Faces {
  top: Face;
  front: Face;
  away: Face;
}
function rockFaces(cx: number, cy: number, u: number, size: number, tall: number, lean: number): Faces {
  const w = size * u;
  const h = w * tall;
  const tilt = (lean - 0.5) * w * 0.3;
  const k = 0.1 + 0.16 * lean;
  const at = (x: number, y: number) => ({ x: cx + x * w, y: cy + y * h });
  const back = { x: cx - 0.2 * w + tilt, y: cy - 0.62 * h };
  const ridge = { x: cx + 0.2 * w + tilt, y: cy - 0.54 * h };
  const left = at(-0.44, -0.2 - k);
  const brow = { x: cx + 0.04 * w + tilt * 0.6, y: cy - 0.1 * h - k * 0.4 * h };
  const right = at(0.42, -0.24);
  return {
    top: [left, back, ridge, right, brow],
    front: [left, brow, at(0.12, 0.42), at(-0.3, 0.4), at(-0.52, 0.2)],
    away: [brow, right, at(0.52, 0.16), at(0.12, 0.42)],
  };
}

// How far a piece is thrown off its tile's centre along the tile, in tiles on
// the ground and, for the battle arena's stand, in tile-widths on screen
// (terrain/standing.ts): the rubble first, then the slabs standing proud of
// it. Across the tile the throw is the same number in both.
const ROCK_THROW_NEAR = 0.7;
const ROCK_THROW_ARENA = 0.5;
const SLAB_THROW_NEAR = 0.5;
const SLAB_THROW_ARENA = 0.3;
// A rock's height over its width, for the rubble and for the slabs.
const ROCK_TALL = 0.5;
const SLAB_TALL = 1.25;
// A slab's width, and how far apart two of one tile stand, both in tiles:
// apart by more than the width, so that three of them side by side are three.
const SLAB_WIDTH = 0.24;
const SLAB_SPACING = 0.27;

interface Rock {
  faces: Faces;
  // Where its foot is on screen, and how large it stands there.
  x: number;
  y: number;
  w: number;
  h: number;
}

// Under this tile width a tile shows one stone.
const FAR_ROCK_PX = 40;

// A stone too far off to show more than a lit face and the shadow beside it.
function drawFarRock(g: Phaser.GameObjects.Graphics, tile: AccentTile, tint: number, air: number) {
  const { gx, gy, haze, detail } = tile;
  const size = 0.22 + hash(gx, gy, 13) * 0.34;
  const at = standingPoint(tile, (hash(gx, gy, 0) - 0.5) * 0.92, (hash(gx, gy, 7) - 0.5) * ROCK_THROW_NEAR, 0, 0, 0.5 * size);
  const w = size * TILE_PX * at.scale;
  if (at.x + w < 0 || at.x - w > CANVAS_W) return;
  const top = at.y - 0.17 * w;
  const foot = at.y + 0.17 * w;
  g.fillStyle(blend(blend(tint, 0x000000, 0.55), haze, air), detail);
  g.fillTriangle(at.x, foot + 0.12 * w, at.x + 0.3 * w, top + 0.1 * w, at.x + 0.86 * w, foot + 0.14 * w);
  g.fillStyle(blend(blend(tint, 0xffffff, 0.34), haze, air), detail);
  g.fillTriangle(at.x - 0.5 * w, foot, at.x - 0.32 * w, top, at.x + 0.5 * w, foot);
  g.fillTriangle(at.x - 0.32 * w, top, at.x + 0.2 * w, top, at.x + 0.5 * w, foot);
}

export function drawDeadFloorAccent(g: Phaser.GameObjects.Graphics, tile: AccentTile) {
  const { gx, gy, depth, haze, detail, regionTint } = tile;
  if (detail <= 0) return;
  const air = depth * 0.75;
  const tint = regionTint ?? FALLBACK_TINT;

  // How many pieces this tile carries varies with the tile, which is what
  // stops a field of rubble from falling into the grid it is drawn on: a fixed
  // count per tile reads as a pattern printed on the ground however much the
  // pieces themselves are jittered.
  //
  // How many get *drawn* thins with distance rather than the pieces being
  // faded out. A frame holds far more distant tiles than near ones, so this is
  // where the cost of the material actually lives, and a rubble field two
  // tiles further off carries its legibility on its silhouette rather than on
  // how many rocks are countable in it.
  // The stones after the first grow in with the tile's size on screen.
  const grown = tile.ahead === null ? 1 : Math.min(1, (TILE_PX * tile.s - FAR_ROCK_PX) / 14);
  if (grown <= 0 || (tile.ahead !== null && detail <= 0.45)) {
    drawFarRock(g, tile, tint, air);
    return;
  }
  const pieces = 1 + Math.floor(hash(gx, gy, 3) * 1.99);
  const drawn = detail > 0.75 ? pieces : Math.min(pieces, 2);

  // Each piece lies on one ground point of its own and is sized by that
  // point's distance, so the bed moves on screen as the ground under it does.
  const rocks: Rock[] = [];
  const place = (dLane: number, jNear: number, throwNear: number, throwArena: number, lift: number, size: number, tall: number, lean: number) => {
    // The whole rock on its own tile's ground: half its width either side.
    const at = standingPoint(tile, dLane, jNear * throwNear, dLane, jNear * throwArena, 0.5 * size);
    const u = TILE_PX * at.scale;
    const y = at.y - lift * u;
    if (outOfFrame(tile, at.x, 0.5 * size * u, y - 0.36 * size * tall * u)) return;
    rocks.push({ faces: rockFaces(at.x, y, u, size, tall, lean), x: at.x, y, w: size * u, h: size * u * tall });
  };
  for (let i = 0; i < drawn; i++) {
    const size = (0.22 + hash(gx, gy, i + 13) * 0.34) * (i ? grown : 1);
    place((hash(gx, gy, i) - 0.5) * 0.92, hash(gx, gy, i + 7) - 0.5, ROCK_THROW_NEAR, ROCK_THROW_ARENA, 0, size, ROCK_TALL, hash(gx, gy, i + 21));
  }

  // The invariant, counted: one slab standing proud of the bed per unit of it,
  // taller than it is wide where the rubble lies flat, side by side across
  // the tile so that none hides another, and each leaning its own way. A
  // uniform lean would read as a magnetic order of its own, and the invariant
  // is unsigned anyway, so there is no direction here to point. Drawn only
  // near enough to be counted -- a half-resolved count is worse than none,
  // since the whole point of it is that it can be checked against the
  // neighbouring domain's.
  if (detail >= 0.6) {
    const invariant = invariantOfTint(tint);
    for (let n = 0; n < invariant; n++) {
      const across = (n - (invariant - 1) / 2) * SLAB_SPACING;
      place(across, hash(gx, gy, 41) - 0.5, SLAB_THROW_NEAR, SLAB_THROW_ARENA, 0.1, SLAB_WIDTH * grown, SLAB_TALL, hash(gx, gy, n + 51));
    }
  }

  // The passes batch by colour: every shadow, then the faces of one light. A
  // rubble field is several pieces to a tile and a whole frame of them, so
  // alternating the fill styles per piece would spend as much of the frame's
  // draw budget switching colour as drawing rock.
  //
  // Every face comes off the domain's own tint, so the rubble states which
  // phase it belongs to at the same time as it states that it cannot be walked
  // on.
  g.fillStyle(blend(blend(tint, 0x000000, 0.62), haze, air), detail * 0.8);
  for (const { x, y, w, h } of rocks) {
    fillConvex(g, [
      { x: x - 0.4 * w, y: y + 0.3 * h },
      { x: x + 0.3 * w, y: y - 0.1 * h },
      { x: x + (0.6 + SHADOW_REACH * (h / w)) * w, y: y + 0.12 * h },
      { x: x + (0.5 + SHADOW_REACH * (h / w)) * w, y: y + 0.36 * h },
      { x: x + 0.12 * w, y: y + 0.52 * h },
    ]);
  }
  const lights: [keyof Faces, number, number][] = [
    ['away', 0x000000, 0.36],
    ['front', 0xffffff, 0.12],
    ['top', 0xfff4e0, 0.46],
  ];
  for (const [face, toward, share] of lights) {
    g.fillStyle(blend(blend(tint, toward, share), haze, air), detail);
    for (const rock of rocks) fillConvex(g, rock.faces[face]);
  }
}
