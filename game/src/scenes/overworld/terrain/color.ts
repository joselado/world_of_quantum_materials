import { COUNTRY_TILES, DRAW_DISTANCE_TILES } from '../projection';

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
  return 1 - t * t * (3 - 2 * t) * Math.exp(-RATE * Math.pow(d, d < 1 ? POWER : FAR_POWER));
}
// The same for the graphics card.
export const GROUND_FOG_GLSL = `float groundFog(float d) {
  d = max(d, 0.0001);
  return 1.0 - smoothstep(${SHUT.toFixed(4)}, ${CLOSES.toFixed(4)}, 1.0 / d) * exp(-${RATE.toFixed(4)} * pow(d, d < 1.0 ? ${POWER.toFixed(4)} : ${FAR_POWER.toFixed(4)}));
}`;
