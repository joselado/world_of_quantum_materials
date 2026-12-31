import { FOCAL } from '../../../art/perspective';
import { CAMERA_BACK_TILES, COUNTRY_TILES, DRAW_DISTANCE_TILES, TILE_SCALE } from '../projection';

// The share of the draw distance from which the ground closes into the haze,
// which sky.ts takes the depth an open pass is measured at from
// (HORIZON_BAND_FROM).
export const FOG_CLOSE = 0.55;

// How much of the air stands over the ground at a share of the draw distance.
// The ground leans hard on aerial perspective, and everything in it reads this
// one curve: the fog laid over the whole plane (sky.ts's addGroundAir) and
// what each object and accent takes for itself (paint.ts).
//
// It runs on past the draw distance, over the far ground (farGround.ts), more slowly
// there, so that a mountain stands on land one sees. All of it is air where that ground
// ends, so the land goes into the sky with no step to cover (WORLDS.md section 4). It
// closes over the land evenly up the screen, where a height is one over a distance:
// evenly over the ground it would be a line. The power leaves the ground underfoot and
// in the middle distance its own colour.
const RATE = 1.17;
const POWER = 1.4;
const FAR_POWER = 0.8;
const [CLOSES, SHUT] = [DRAW_DISTANCE_TILES / 34, DRAW_DISTANCE_TILES / (COUNTRY_TILES - 2)];
export function groundFog(depthRatio: number): number {
  const d = Math.max(0, depthRatio);
  const t = Math.min(1, Math.max(0, (1 / d - SHUT) / (CLOSES - SHUT)));
  const through = airWay(depthRatio);
  return 1 - t * t * (3 - 2 * t) * Math.exp(-RATE * Math.pow(through, through < 1 ? POWER : FAR_POWER));
}
// How long a tile of the land in view is, against one of the road. In a fight the land is
// at its real scale, so there is as much more air over each tile of it (relief.ts's
// setRelief), all the way from the eye, which is EYE_BACK behind the player.
let tileLength = 1;
const EYE_BACK = (FOCAL / TILE_SCALE + CAMERA_BACK_TILES) / DRAW_DISTANCE_TILES;
export const airWay = (depthRatio: number) => Math.max(0, depthRatio * tileLength + EYE_BACK * (tileLength - 1));
export const setTileLength = (length: number) => (tileLength = length);
export const tileLengthInView = () => tileLength;
// The same for the graphics card.
export const GROUND_FOG_GLSL = `float groundFog(float d, float tileLength) {
  float through = max(0.0001, d * tileLength + ${EYE_BACK.toFixed(4)} * (tileLength - 1.0));
  d = max(d, 0.0001);
  return 1.0 - smoothstep(${SHUT.toFixed(4)}, ${CLOSES.toFixed(4)}, 1.0 / d) * exp(-${RATE.toFixed(4)} * pow(through, through < 1.0 ? ${POWER.toFixed(4)} : ${FAR_POWER.toFixed(4)}));
}`;
