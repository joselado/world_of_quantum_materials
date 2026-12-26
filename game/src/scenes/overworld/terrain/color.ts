// The share of the draw distance from which the ground closes into the haze,
// which sky.ts takes the depth an open pass is measured at from
// (HORIZON_BAND_FROM).
export const FOG_CLOSE = 0.55;

// How much of the air stands over the ground at a share of the draw distance.
// The ground leans hard on aerial perspective, and everything in it reads this
// one curve: the fog laid over the whole plane (sky.ts's drawGroundFog) and
// what each object and accent takes for itself (paint.ts).
//
// It is total at the end of the draw distance, so the deepest row drawn
// (paint.ts's `deepestRow`) *is* the colour of the air there, and the land
// hands off to the far land and the sky with no step to cover (WORLDS.md
// section 4). The remaining blend is taken smoothly over the farther half,
// which leaves the ground underfoot and in the middle distance its own colour.
export function groundFog(depthRatio: number): number {
  const close = smoothstep(Math.min(1, Math.max(0, (depthRatio - 0.42) / 0.58)));
  const far = 0.8 * Math.pow(Math.max(0, depthRatio), 1.15);
  return far + (1 - far) * close;
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}
