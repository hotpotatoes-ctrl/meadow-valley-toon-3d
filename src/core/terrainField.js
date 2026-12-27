import { fbm2D, smoothstep, clamp } from './noise.js';

/**
 * Expanded procedural anime-toon valley map (~192x192 core, 360m mountain horizon).
 * Features:
 *  - Winding sky-blue caustic river with wide lagoon, two small grassy islets, and deeply carved bed.
 *  - Elevated northeastern Waterfall Bluff feeding the river upstream.
 *  - Elevated western Windmill Ridge (-28, -20) & flat eastern Sky Arena plateau (32, -16).
 *  - Seamless multi-branch ochre dirt trail network connecting all 5 scenic zones.
 */

export const WATER_LEVEL = 0.0;
export const WORLD_HALF_EXTENT = 86;

/** Stream centerline X as a smooth function of Z */
export function streamCenterX(z) {
  return (
    7.2 +
    Math.sin(z * 0.092 - 0.3) * 5.6 -
    z * 0.035 +
    Math.cos(z * 0.048 + 0.85) * 1.9
  );
}

/** Stream half-width varies smoothly into a wide calm lagoon in front */
export function streamHalfWidth(z) {
  const pondBulge = Math.exp(-Math.pow((z - 6.0) / 10.5, 2)) * 3.8;
  const bendBulge = Math.exp(-Math.pow((z + 15.0) / 11.0, 2)) * 2.2;
  return 2.6 + pondBulge + bendBulge + Math.sin(z * 0.14) * 0.42;
}

/** Small scenic grassy islands inside the wide lagoon */
function islandMask(x, z) {
  const d1 = Math.hypot((x - 9.2) * 0.86, (z - 6.2) * 1.1);
  const isl1 = 1.0 - smoothstep(1.5, 3.25, d1);
  const d2 = Math.hypot((x - 6.8) * 1.05, (z + 15.8) * 0.92);
  const isl2 = 1.0 - smoothstep(1.15, 2.55, d2);
  return Math.max(isl1, isl2);
}

/** Signed distance into water (< 0 inside river, > 0 on dry land) */
export function streamFactor(x, z) {
  const cx = streamCenterX(z);
  const hw = streamHalfWidth(z);
  const bankWave = Math.sin(z * 0.28 + x * 0.2) * 0.4;
  const mainSigned = Math.abs(x - cx) + bankWave - hw;

  // Scenic back arm curving behind the cypress shrine grove
  const armCenterZ = -13.5 + Math.sin(x * 0.13) * 2.4;
  const armMaskX = smoothstep(10.0, 2.5, x) * smoothstep(-34.0, -22.0, x);
  const armSigned = armMaskX > 0.01 ? Math.abs(z - armCenterZ) - 2.15 + (1.0 - armMaskX) * 8.5 : 99.0;

  let s = Math.min(mainSigned, armSigned);

  // Raise both lagoon islets cleanly above water
  const isl = islandMask(x, z);
  if (isl > 0.001) {
    s = Math.max(s, isl * 2.35 - 0.18);
  }
  return s;
}

/** 0..1 smooth mask where 1 is deep water, 0 is bank/dry land */
export function getWaterDepth(x, z) {
  const s = streamFactor(x, z);
  return clamp(smoothstep(0.5, -2.25, s), 0, 1);
}

/** Winding dirt trail mask linking all 5 zones smoothly */
export function getPathMask(x, z) {
  const edgeNoise = (fbm2D(x * 0.19 + 4.1, z * 0.19 - 2.3, 2) - 0.5) * 1.3;

  // 1. Main East-West valley road (Clearing -> Bridge -> Sky Arena)
  const pEW = -2.4 + Math.sin(x * 0.11 + 0.4) * 3.1;
  const wEW = 1.6 + Math.sin(x * 0.16) * 0.34;
  const ewBound = smoothstep(-38, -28, x) * smoothstep(46, 36, x);
  const maskEW = (1.0 - smoothstep(wEW * 0.42, wEW * 1.18, Math.abs(z - pEW) + edgeNoise)) * ewBound;

  // 2. Trail curving NW up to Windmill Ridge (-28, -20)
  const pNW = -2.4 - smoothstep(2, -30, x) * 17.5 + Math.sin(x * 0.18) * 1.6;
  const nwBound = smoothstep(4.0, -3.5, x) * smoothstep(-38.0, -28.0, x);
  const maskNW = (1.0 - smoothstep(0.7, 2.0, Math.abs(z - pNW) + edgeNoise)) * nwBound;

  // 3. Clearing crossroads circle
  const maskClear = 1.0 - smoothstep(2.2, 4.3, Math.hypot((x + 0.8) * 0.78, (z - 0.2) * 0.85) + edgeNoise * 0.7);

  // 4. Shrine hollow earthy courtyard
  const maskShrine = 1.0 - smoothstep(2.6, 5.2, Math.hypot((x + 12.2) * 0.72, (z + 25.0) * 0.75) + edgeNoise * 0.7);

  // 5. Sky Arena ring path
  const dArena = Math.hypot(x - 32.0, z + 15.5);
  const maskArena = (1.0 - smoothstep(0.65, 1.85, Math.abs(dArena - 7.4))) * 0.76;

  // 6. Subtle riverside path down to pier dock
  const pDock = Math.hypot((x - 1.5) * 0.6, (z - 5.2) * 1.0);
  const maskDock = (1.0 - smoothstep(1.1, 2.6, pDock + edgeNoise * 0.6)) * 0.72;

  const waterCut = smoothstep(-0.2, 0.85, streamFactor(x, z));
  return clamp(Math.max(maskEW * 0.9, maskNW * 0.84, maskClear * 0.86, maskShrine * 0.8, maskArena, maskDock) * waterCut, 0, 1);
}

/** 0..1 organic lush grass clustering factor */
export function getGrassDensity(x, z) {
  const n = fbm2D(x * 0.12 + 3.2, z * 0.12 - 5.4, 2);
  const bankBoost = smoothstep(0.0, 1.5, streamFactor(x, z));
  const arenaTrim = smoothstep(5.0, 8.8, Math.hypot(x - 32.0, z + 15.5));
  return clamp((0.5 + n * 0.5) * bankBoost * (0.3 + arenaTrim * 0.7), 0, 1);
}

/** Smooth continuous valley elevation with waterfall cliff, windmill ridge & arena plateau */
export function getTerrainHeight(x, z) {
  const roll =
    (fbm2D(x * 0.028 + 11.3, z * 0.028 - 7.1, 3) - 0.48) * 2.1 +
    Math.sin(x * 0.044) * Math.cos(z * 0.042) * 0.32;

  // Keep central clearing smooth and welcoming
  const clearFlat = 1.0 - smoothstep(9.0, 19.0, Math.hypot(x, z));

  // Broad outer rolling bowl around the expanded valley
  const distFromCenter = Math.hypot(x * 0.88, z + 5.0);
  const outerLift = smoothstep(38.0, 92.0, distFromCenter) * 8.4;

  // Elevated western Windmill Ridge (-28, -20)
  const wmDist = Math.hypot((x + 28.0) * 0.84, (z + 20.0) * 0.9);
  const wmLift = (1.0 - smoothstep(8.0, 22.0, wmDist)) * 3.85;

  // Broad flat eastern Sky Arena plateau (32, -15.5)
  const arDist = Math.hypot(x - 32.0, z + 15.5);
  const arLift = (1.0 - smoothstep(9.5, 22.0, arDist)) * 2.75;

  // Northeastern Waterfall Cliff Bluff behind the upstream river bend (around 12, -31)
  const wfDist = Math.hypot((x - 12.5) * 0.72, (z + 34.5) * 0.88);
  const wfBluff = (1.0 - smoothstep(5.5, 13.5, wfDist)) * 6.8;

  let h = 0.6 + roll * (1.0 - clearFlat * 0.65) * 0.72 + outerLift + wmLift + arLift + wfBluff;

  // Smooth flat plaza top on Sky Arena plateau
  const arenaCap = 1.0 - smoothstep(7.8, 10.6, arDist);
  h = h * (1.0 - arenaCap) + 3.25 * arenaCap;

  // Deeply carved stream bed (zero shoreline Z-fighting!)
  const s = streamFactor(x, z);
  const bankBlend = smoothstep(2.3, -1.4, s);
  const riverbed = -1.42 + (fbm2D(x * 0.1, z * 0.1, 2) - 0.5) * 0.14;
  // Don't carve straight through the far northern cliff bluff
  const cliffGuard = smoothstep(-25.0, -32.0, z);
  h = h * (1.0 - bankBlend * (1.0 - cliffGuard)) + riverbed * bankBlend * (1.0 - cliffGuard);

  // Raise both scenic lagoon islets cleanly above water
  const isl = islandMask(x, z);
  if (isl > 0.01) {
    h = Math.max(h, 0.12 + isl * 0.85);
  }

  return h;
}

export function isDryLand(x, z, margin = 0.7) {
  return streamFactor(x, z) > margin;
}
