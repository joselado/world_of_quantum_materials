import type { ContourPoint, TileContour } from '../../../art/contours';
import { LANE_PX } from '../../../art/perspective';
import { fillPolygon } from '../../../art/shapes';
import { isDomainTint } from '../../../world/generators/world3';
import { TILE_SCALE, projectTile } from '../projection';
import type { PhaseBorder, PhaseBorders, TerrainTile, TerrainView } from './types';

// The lit line between two bulk phases that touch (world 3's shape, wherever
// it is played). Bulk-boundary correspondence asks for an edge channel on
// every such border, and the walkable seam is only the part of the network
// that is wide enough to stand on. Where a wall of the guardian or of a pass
// lies over a seam, behind the end of a road and past the sides of the grid,
// the same channel runs on as a line in the ledge's own colour, too narrow to
// walk.
//
// The tints break along the tile edges, so the line follows those, and it
// ends on the corner that the traced boundary has moved (art/contours.ts)
// where it meets the ledge.

// How far the side margins are lined, in tiles: past the widest lane window
// of the deepest row drawn (projection.ts's laneClipAt).
const MARGIN_REACH = 44;

export function buildPhaseBorders(tiles: TerrainTile[][], contours: (TileContour | null)[][], farEdgeRow: number): PhaseBorders | null {
  const cols = tiles[0].length;
  const meet = (a: number | null, b: number | null) => a !== b && isDomainTint(a) && isDomainTint(b);
  const lattice = (i: number, j: number): ContourPoint => ({ x: i - 0.5, y: j - 0.5 });
  // An outline starts at its tile's far-left corner.
  const corner = (i: number, j: number) => contours[j]?.[i]?.outline[0] ?? lattice(i, j);

  const rows = tiles.map((row, y) => {
    const out: PhaseBorder[] = [];
    // The far edge row has no border on its far side: what is drawn past it
    // is the same row again.
    if (y > farEdgeRow) {
      const beyond = tiles[y - 1];
      const met = (x: number) =>
        x < 0 || x >= cols
          ? meet(beyond[x < 0 ? 0 : cols - 1].marginTint, row[x < 0 ? 0 : cols - 1].marginTint)
          : meet(beyond[x].regionTint, row[x].regionTint);
      for (let x = -1; x <= cols; x++) {
        if (!met(x)) continue;
        const from = x;
        while (x < cols && met(x + 1)) x++;
        const a = from < 0 ? lattice(-MARGIN_REACH, y) : corner(from, y);
        const b = x >= cols ? lattice(cols + MARGIN_REACH, y) : x < 0 ? lattice(0, y) : corner(x + 1, y);
        out.push({ a, b, across: true });
      }
    }
    for (let x = 1; x < cols; x++) {
      if (meet(row[x - 1].regionTint, row[x].regionTint)) out.push({ a: corner(x, y), b: corner(x, y + 1), across: false });
    }
    return out;
  });
  if (!rows.some((row) => row.length)) return null;

  const pastEdge = (tintOf: (tile: TerrainTile) => number | null) => {
    const edge = tiles[farEdgeRow].map(tintOf);
    return edge.flatMap((tint, x) => (x > 0 && meet(edge[x - 1], tint) ? [{ a: lattice(x, 0), b: lattice(x, 1), across: false }] : []));
  };
  return { rows, besideRoad: pastEdge((tile) => tile.regionTint), pastRoad: pastEdge((tile) => tile.marginTint) };
}

// Half the width of the line and of the glow around it, in tiles. The
// narrowest road is three tiles wide.
export const LINE_HALF_WIDTH = 0.045;
export const GLOW_HALF_WIDTH = 0.16;
export const GLOW_ALPHA = 0.3;

// Draws a row's borders over its ground and under what stands on it, in the
// colour that the ledge has on that row, haze included. `rowShift` moves
// them onto the row being drawn, for the rows that repeat the far edge.
export function drawPhaseBorders(view: TerrainView, borders: PhaseBorder[], color: number, rowShift: number) {
  const g = view.gfx;
  for (const [half, alpha] of [[GLOW_HALF_WIDTH, GLOW_ALPHA], [LINE_HALF_WIDTH, 1]]) {
    g.fillStyle(color, alpha);
    for (const { a, b, across } of borders) {
      const p = projectTile(a.x - view.camX, view.camY - a.y - rowShift);
      const q = projectTile(b.x - view.camX, view.camY - b.y - rowShift);
      const wp = Math.max(0.5, half * TILE_SCALE * LANE_PX * p.scale);
      const wq = Math.max(0.5, half * TILE_SCALE * LANE_PX * q.scale);
      fillPolygon(
        g,
        across
          ? [{ x: p.x - wp, y: p.y - wp / 2 }, { x: q.x + wq, y: q.y - wq / 2 }, { x: q.x + wq, y: q.y + wq / 2 }, { x: p.x - wp, y: p.y + wp / 2 }]
          : [{ x: p.x - wp, y: p.y }, { x: p.x + wp, y: p.y }, { x: q.x + wq, y: q.y }, { x: q.x - wq, y: q.y }]
      );
    }
  }
}
