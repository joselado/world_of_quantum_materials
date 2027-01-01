import Phaser from 'phaser';
import { blend } from '../../../../art/colors';
import { fillConvex } from '../../../../art/shapes';
import { LANE_PX, type ProjectedPoint } from '../../../../art/perspective';
import { CAMERA_BACK_TILES, DRAW_DISTANCE_TILES, TILE_SCALE, frame, projectTile } from '../../projection';
import { hazeTarget } from '../../sky';
import type { FeatureCore } from '../../../../world/mapgen';
import type { TerrainView } from '../types';

// 'ice' (the Vortex Glacier, world 5): the vortex pits punched through the
// sheet of ice the player crosses. The dark melt water around the sheet, with
// its floes, is pools.ts's, and the pressure ice standing in it is crag.ts's.
//
// A pit is drawn whole, once, by drawVortices, with the row of ground its near
// rim lies on (paint.ts's drawTerrain), because what is in it
// is one thing spanning every tile of its disc: an Abrikosov vortex. The
// order parameter vanishes in a small normal core, the flux the sheet has
// expelled from everywhere else threads through that core, and a persistent
// supercurrent circulates around it, densest at the core and decaying
// outward over the penetration depth. So the pit is a bowl darkening toward
// its centre; streamlines spiral in from its rim to its core, thinning
// outward; the whole pattern turns slowly and steadily -- a persistent
// current never slows -- in the same sense in every pit, since the trapped
// flux all points one way; and the core glows, the only light this world makes itself
// (WORLDS.md section 2, world 5; STYLE.md's "Off-path terrain materials").
//
// Every point of it is generated on the ground plane, in tiles around the
// core, and projected with the tile projection (projectTile), so the swirl
// lies flat in the ice, foreshortens with the pit and stands still in the
// world as the camera moves. No floe drifts over the pit's own tiles, so
// the streamlines are the only lines in the bowl.

// The bowl's radius is the punched radius less this, in tiles, so a lip of
// water stays between the bowl and the side of the ice.
const BOWL_INSET = 0.5;
// The normal core, as a fraction of the pit's radius, with a floor so the
// smallest pit still has a core the glow can be seen in.
const CORE_FRACTION = 0.12;
const CORE_MIN = 0.35;
// The bowl darkens evenly from its edge to its centre. The edge is faint, so it
// never reads as a second rim inside the real one, and the floor still falls away
// to a dark centre.
const BOWL_DARK = 0x0a1620;
const BOWL_EDGE_ALPHA = 0.05;
const BOWL_CENTRE_ALPHA = 0.63;
// The circulating current: this many arms, each winding this far around
// per tile of radius, the whole pattern turning once in ROTATION_MS. The
// sign of the pitch and of the turn is the sign of the trapped flux, and
// the sheet was cooled in one field, so every pit shares both.
const ARMS = 4;
const ARM_PITCH = 1.4;
const ROTATION_MS = 12000;
// An arm's light decays outward from the core over this fraction of its
// length: the penetration depth in the pit's own units.
const PENETRATION = 0.65;
// Each arm is traced in this many buckets of this many segments, a bucket
// being the run of arm one line style covers.
const ARM_BUCKETS = 4;
const ARM_BUCKET_STEPS = 3;
// The streamlines are lit by the core, not lights themselves: their colour
// and alpha are held so that even at the core they stay below the walkable
// ice's own value, and well below the core, which is the one light here.
const ARM_LIGHT = 0xb8dcea;
const ARM_ALPHA = 0.6;
// One faint closed streamline between the arms, at this fraction of the bowl's
// radius.
const RING_FRACTION = 0.66;
const RING_ALPHA = 0.18;
// Segments around a full circle, for the rings, the bowl and the core. A smaller circle on screen takes fewer, as many as keep its corners
// within a fraction of a pixel.
const CIRCLE_STEPS = 28;
const CIRCLE_STEPS_MIN = 10;
const CIRCLE_STEPS_PER_ROOT_PX = 2.2;
// The core: dark where the condensate is gone, with the trapped flux glowing
// in it -- the brightest point in the pit and brighter than the ice, since
// it is the only light this world makes itself. The pulse is slow and shallow because
// trapped flux is trapped: it is not going anywhere, and it never goes out.
const CORE_DARK = 0x06101a;
const FLUX_GLOW = 0x8fe0f4;
const FLUX_BRIGHT = 0xecfaff;
const PULSE_MS = 1100;
// Where the pass stops drawing and how it fades before that, as a share of the
// draw distance: past it a pit is a thin dark line in the air, and its vortex only costs.
const VORTEX_MAX_DEPTH = 0.55;
const VORTEX_FADE_FROM = VORTEX_MAX_DEPTH * 0.62;
// A ground point this close to the camera plane, or behind it, is clipped to
// the plane, where the projection pins it to the bottom of the frame -- which
// is where the ground it stands on leaves the frame too.
const NEAR_EPS = 0.05;

// A ground point on screen, and whether it had to be clipped to the camera
// plane to get there.
interface GroundPoint {
  p: ProjectedPoint;
  clipped: boolean;
}

// Every pit in view, each drawn whole. Depth is measured the way the tile
// pass measures a row -- the pit's centre row's far edge against the draw
// distance. `due` picks the pits to draw by the row their near rim lies on.
export function drawVortices(view: TerrainView, due: (row: number) => boolean = () => true) {
  const haze = hazeTarget(view, view.biome);
  for (const pit of view.plan.features) {
    if (!due(pit.y + Math.floor(pit.radius) + 1)) continue;
    const depthFar = view.camY - pit.y + 0.5;
    // Wholly behind the camera: none of it is in frame.
    if (depthFar + pit.radius + CAMERA_BACK_TILES <= 0) continue;
    const depthRatio = Phaser.Math.Clamp(depthFar / DRAW_DISTANCE_TILES, 0, 1);
    const fade = Phaser.Math.Clamp((VORTEX_MAX_DEPTH - depthRatio) / (VORTEX_MAX_DEPTH - VORTEX_FADE_FROM), 0, 1);
    if (fade <= 0 || besideFrame(view, pit)) continue;
    drawVortex(view, pit, haze, depthRatio, fade);
  }
}

// Whether a pit lies wholly to one side of the frame: the square around it does.
function besideFrame({ camX, camY }: TerrainView, { x, y, radius }: FeatureCore): boolean {
  const near = NEAR_EPS - CAMERA_BACK_TILES;
  const at = (side: number) => [radius, -radius].map((far) => projectTile(x + side * radius - camX, Math.max(near, camY - y + far)).x);
  return Math.max(...at(1)) < frame.x0 || Math.min(...at(-1)) > frame.x1;
}

function drawVortex(view: TerrainView, pit: FeatureCore, haze: number, depthRatio: number, fade: number) {
  const g = view.gfx;
  const { camX, camY, now } = view;
  const air = depthRatio * 0.75;
  const rOut = Math.max(0.6, pit.radius - BOWL_INSET);
  const rCore = Math.max(CORE_MIN, pit.radius * CORE_FRACTION);
  const armLen = rOut - rCore;
  // The core's own screen scale, for line widths.
  const s = projectTile(pit.x - camX, camY - pit.y).scale;

  // A point `r` tiles from the core at ground angle `theta`, on screen.
  const at = (r: number, theta: number): GroundPoint => {
    const lane = pit.x + r * Math.cos(theta) - camX;
    const depth = camY - (pit.y + r * Math.sin(theta));
    const near = NEAR_EPS - CAMERA_BACK_TILES;
    return { p: projectTile(lane, Math.max(near, depth)), clipped: depth < near };
  };
  const circle = (r: number): GroundPoint[] => {
    const pts: GroundPoint[] = [];
    const n = Phaser.Math.Clamp(Math.ceil(CIRCLE_STEPS_PER_ROOT_PX * Math.sqrt(r * TILE_SCALE * LANE_PX * s)), CIRCLE_STEPS_MIN, CIRCLE_STEPS);
    for (let i = 0; i < n; i++) pts.push(at(r, (i / n) * Math.PI * 2));
    return pts;
  };

  // The bowl, a fan about its centre.
  const bowlColor = blend(BOWL_DARK, haze, air);
  const edge = circle(rOut);
  const centre = at(0, 0).p;
  g.fillGradientStyle(bowlColor, bowlColor, bowlColor, bowlColor, BOWL_CENTRE_ALPHA * fade, BOWL_EDGE_ALPHA * fade, BOWL_EDGE_ALPHA * fade, BOWL_EDGE_ALPHA * fade);
  edge.forEach(({ p }, i) => {
    const q = edge[(i + 1) % edge.length].p;
    g.fillTriangle(centre.x, centre.y, p.x, p.y, q.x, q.y);
  });

  // The closed streamline, faint.
  const lightColor = blend(ARM_LIGHT, haze, air);
  const ringAt = rOut * RING_FRACTION;
  g.lineStyle(Math.max(0.6, s), lightColor, RING_ALPHA * (0.5 + Math.exp(-((ringAt - rCore) / armLen) / PENETRATION)) * fade);
  tracePath(g, circle(ringAt), true);

  // The arms: each a spiral from the core out to the rim, brightest and
  // widest at the core, the whole set turning together.
  const spin = ((now % ROTATION_MS) / ROTATION_MS) * Math.PI * 2;
  for (let arm = 0; arm < ARMS; arm++) {
    const theta0 = spin + (arm * Math.PI * 2) / ARMS;
    for (let b = 0; b < ARM_BUCKETS; b++) {
      const t0 = b / ARM_BUCKETS;
      const t1 = (b + 1) / ARM_BUCKETS;
      const tm = (t0 + t1) / 2;
      const decay = Math.exp(-tm / PENETRATION);
      g.lineStyle((1.2 + 2 * (1 - tm)) * Math.max(0.7, s), lightColor, ARM_ALPHA * decay * fade);
      const pts: GroundPoint[] = [];
      for (let i = 0; i <= ARM_BUCKET_STEPS; i++) {
        const t = t0 + (t1 - t0) * (i / ARM_BUCKET_STEPS);
        const r = rCore + armLen * t;
        pts.push(at(r, theta0 + ARM_PITCH * (r - rCore)));
      }
      tracePath(g, pts, false);
    }
  }

  // The core: the normal region, the flux in it, and its lit edge.
  const pulse = 0.8 + 0.2 * Math.sin(now / PULSE_MS + pit.x * 0.4);
  g.fillStyle(blend(CORE_DARK, haze, air), 0.7 * fade);
  fillConvex(
    g,
    circle(rCore).map((gp) => gp.p)
  );
  g.fillStyle(blend(FLUX_GLOW, haze, air), 0.85 * pulse * fade);
  fillConvex(
    g,
    circle(rCore * 0.72).map((gp) => gp.p)
  );
  g.fillStyle(blend(FLUX_BRIGHT, haze, air), 0.95 * pulse * fade);
  fillConvex(
    g,
    circle(rCore * 0.4).map((gp) => gp.p)
  );
  g.lineStyle(Math.max(0.8, 1.4 * s), blend(FLUX_BRIGHT, haze, air), 0.45 * fade);
  tracePath(g, circle(rCore), true);
}

// Strokes a run of ground points as one path, broken wherever two points in
// a row were clipped to the camera plane: a segment between two pinned
// points would run along the bottom of the frame rather than across ground.
function tracePath(g: Phaser.GameObjects.Graphics, pts: GroundPoint[], closed: boolean) {
  if (pts.length < 2) return;
  g.beginPath();
  g.moveTo(pts[0].p.x, pts[0].p.y);
  for (let i = 1; i < pts.length; i++) {
    if (pts[i].clipped && pts[i - 1].clipped) g.moveTo(pts[i].p.x, pts[i].p.y);
    else g.lineTo(pts[i].p.x, pts[i].p.y);
  }
  if (closed && !(pts[0].clipped && pts[pts.length - 1].clipped)) g.lineTo(pts[0].p.x, pts[0].p.y);
  g.strokePath();
}
