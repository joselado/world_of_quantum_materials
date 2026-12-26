import Phaser from 'phaser';
import { SUMMER_TREE, drawBush, drawTree, hasTree } from '../../../../art/trees';
import type { AccentTile } from '../types';

// A wood of several greens, most of its trees the plain one.
const STYLES = [
  SUMMER_TREE,
  SUMMER_TREE,
  { ...SUMMER_TREE, canopy: 0x3f7d36, canopyShade: 0x205022 },
  SUMMER_TREE,
  { ...SUMMER_TREE, canopy: 0x27624a, canopyShade: 0x123a2c },
];

// 'forest' (the Mean Fields, world 1): dense summer canopy. This is the
// gentlest impassable terrain in the game and the bottom of the escalation
// spine -- you just would not walk into it -- so it is drawn as a wood rather
// than as a hazard: no glow, no motion, nothing that suggests it would hurt.
// The tree sprites themselves live in art/trees.ts.
export function drawForestAccent(g: Phaser.GameObjects.Graphics, tile: AccentTile) {
  if (!hasTree(tile.gx, tile.gy)) {
    drawBush(g, tile);
    return;
  }
  drawTree(g, tile, STYLES[(((tile.gx * 7 + tile.gy * 13) % 5) + 5) % 5]);
}
