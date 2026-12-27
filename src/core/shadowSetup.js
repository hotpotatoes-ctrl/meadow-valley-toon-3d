import * as THREE from 'three';
import { PALETTES } from '../data/palettes.js';

/**
 * Shared uniforms synced across EVERY custom anime toon shader
 * (sky, terrain, grass, wildflowers, foliage, trunks, rocks, water, particles).
 * Changing palette, wind, smoothness, shadow depth, or sun angle updates the
 * entire world seamlessly in a single frame.
 */
export function createSharedUniforms(initialPaletteKey = 'ghibli') {
  const p = PALETTES[initialPaletteKey] || PALETTES.ghibli;

  const sunDir = new THREE.Vector3(0.55, 0.56, 0.36).normalize();

  return {
    uTime: { value: 0 },
    uWindStrength: { value: 0.62 },
    uWindGust: { value: 0 },
    uSmoothness: { value: 0.78 },
    uShadowDepth: { value: 0.85 },
    uFloatStrength: { value: 0.7 },
    uSunDir: { value: sunDir },
    uPointerWorld: { value: new THREE.Vector3(999, 0, 999) },
    uPointerActive: { value: 0 },

    // Sky
    uSkyZenith: { value: new THREE.Color(p.skyZenith) },
    uSkyMid: { value: new THREE.Color(p.skyMid) },
    uSkyHorizon: { value: new THREE.Color(p.skyHorizon) },
    uCloudLit: { value: new THREE.Color(p.cloudLit) },
    uCloudShade: { value: new THREE.Color(p.cloudShade) },
    uFogColor: { value: new THREE.Color(p.fogColor) },

    // Grass & Ground
    uGrassLit: { value: new THREE.Color(p.grassLit) },
    uGrassMid: { value: new THREE.Color(p.grassMid) },
    uGrassShadow: { value: new THREE.Color(p.grassShadow) },
    uGrassTip: { value: new THREE.Color(p.grassTip) },

    // Dirt
    uDirtLit: { value: new THREE.Color(p.dirtLit) },
    uDirtMid: { value: new THREE.Color(p.dirtMid) },
    uDirtShadow: { value: new THREE.Color(p.dirtShadow) },

    // Trunks
    uTrunkDark: { value: new THREE.Color(p.trunkDark) },
    uTrunkMid: { value: new THREE.Color(p.trunkMid) },
    uTrunkLit: { value: new THREE.Color(p.trunkLit) },

    // Foliage
    uFoliageTop: { value: new THREE.Color(p.foliageTop) },
    uFoliageMid: { value: new THREE.Color(p.foliageMid) },
    uFoliageDeep: { value: new THREE.Color(p.foliageDeep) },
    uFoliageRim: { value: new THREE.Color(p.foliageRim) },

    // Rocks
    uRockLit: { value: new THREE.Color(p.rockLit) },
    uRockShade: { value: new THREE.Color(p.rockShade) },
    uRockMoss: { value: new THREE.Color(p.rockMoss) },

    // Water
    uWaterDeep: { value: new THREE.Color(p.waterDeep) },
    uWaterShallow: { value: new THREE.Color(p.waterShallow) },
    uWaterCaustic: { value: new THREE.Color(p.waterCaustic) },
    uWaterSparkle: { value: new THREE.Color(p.waterSparkle) },
  };
}

export function applyPaletteToUniforms(uniforms, paletteKey, targetScene = null, lights = null) {
  const p = PALETTES[paletteKey] || PALETTES.ghibli;

  const map = {
    uSkyZenith: p.skyZenith,
    uSkyMid: p.skyMid,
    uSkyHorizon: p.skyHorizon,
    uCloudLit: p.cloudLit,
    uCloudShade: p.cloudShade,
    uFogColor: p.fogColor,
    uGrassLit: p.grassLit,
    uGrassMid: p.grassMid,
    uGrassShadow: p.grassShadow,
    uGrassTip: p.grassTip,
    uDirtLit: p.dirtLit,
    uDirtMid: p.dirtMid,
    uDirtShadow: p.dirtShadow,
    uTrunkDark: p.trunkDark,
    uTrunkMid: p.trunkMid,
    uTrunkLit: p.trunkLit,
    uFoliageTop: p.foliageTop,
    uFoliageMid: p.foliageMid,
    uFoliageDeep: p.foliageDeep,
    uFoliageRim: p.foliageRim,
    uRockLit: p.rockLit,
    uRockShade: p.rockShade,
    uRockMoss: p.rockMoss,
    uWaterDeep: p.waterDeep,
    uWaterShallow: p.waterShallow,
    uWaterCaustic: p.waterCaustic,
    uWaterSparkle: p.waterSparkle,
  };

  for (const [k, hex] of Object.entries(map)) {
    uniforms[k].value.set(hex);
  }

  if (targetScene?.fog) {
    targetScene.fog.color.set(p.fogColor);
  }
  if (lights?.sun) {
    lights.sun.color.set(p.sunColor);
  }
  if (lights?.hemi) {
    lights.hemi.color.set(p.hemiSky);
    lights.hemi.groundColor.set(p.hemiGround);
  }
}

/**
 * Shared GLSL snippet to sample Three.js directional shadow map cleanly
 * inside custom ShaderMaterials (works reliably with PCFSoftShadowMap).
 */
export const SHADOW_GLSL_HELPERS = /* glsl */ `
float animeHash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float animeNoise2D(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = animeHash21(i);
  float b = animeHash21(i + vec2(1.0, 0.0));
  float c = animeHash21(i + vec2(0.0, 1.0));
  float d = animeHash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float animeFbm2D(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    v += a * animeNoise2D(p);
    p *= 2.03;
    a *= 0.5;
  }
  return v;
}
`;
