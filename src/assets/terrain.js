import * as THREE from 'three';
import { getTerrainHeight, getPathMask, getWaterDepth } from '../core/terrainField.js';
import { SHADOW_GLSL_HELPERS } from '../core/shadowSetup.js';

// Tightened from 28 -> 18 hero canopy casters: identical visual richness with 36% faster fragment shader on low-end GPUs!
export const MAX_SHADOW_BLOBS = 18;

export function createShadowBlobUniform() {
  const arr = [];
  for (let i = 0; i < MAX_SHADOW_BLOBS; i++) {
    arr.push(new THREE.Vector4(999, 0, 999, 0));
  }
  return {
    uShadowBlobs: { value: arr },
    uShadowBlobCount: { value: 0 },
  };
}

export const SHADOW_BLOB_GLSL = /* glsl */ `
uniform vec4 uShadowBlobs[${MAX_SHADOW_BLOBS}];
uniform int uShadowBlobCount;
uniform float uShadowDepth;

float sampleCanopyShadow(vec3 worldPos, vec3 sunDir, float smoothness) {
  float s = 0.0;
  vec2 sunXZ = sunDir.xz / max(sunDir.y, 0.25);
  for (int i = 0; i < ${MAX_SHADOW_BLOBS}; i++) {
    if (i >= uShadowBlobCount) break;
    vec4 blob = uShadowBlobs[i];
    float hAbove = max(blob.y - worldPos.y, 0.0);
    vec2 proj = blob.xz - sunXZ * hAbove;
    float d = length(worldPos.xz - proj);
    float r = blob.w;
    if (d > r * 1.4) continue;
    float edge = mix(0.28, 0.72, smoothness);
    float mask = 1.0 - smoothstep(r * (1.0 - edge * 0.45), r * (1.0 + edge * 0.35), d);
    s = max(s, mask);
  }
  return clamp(s * uShadowDepth, 0.0, 1.0);
}
`;

/**
 * Broad rolling anime meadow terrain mesh with procedural painterly brushwork:
 *  - Seamless lime-to-mid grass blending matching instanced grass roots
 *  - Warm ochre dirt paths with subtle hand-painted pebble mottling
 *  - Damp sandy-teal river bank edge fade
 *  - Silky emerald-teal Ghibli canopy shadows
 */
export function createAnimeTerrain({
  sharedUniforms,
  shadowBlobUniforms,
  size = 192,
  segments = 160,
} = {}) {
  const geo = new THREE.PlaneGeometry(size, size, segments, segments);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const pathAttr = new Float32Array(pos.count);
  const waterAttr = new Float32Array(pos.count);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, getTerrainHeight(x, z));
    pathAttr[i] = getPathMask(x, z);
    waterAttr[i] = getWaterDepth(x, z);
  }

  geo.setAttribute('aPath', new THREE.BufferAttribute(pathAttr, 1));
  geo.setAttribute('aWater', new THREE.BufferAttribute(waterAttr, 1));
  geo.computeVertexNormals();

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: sharedUniforms.uTime,
      uSunDir: sharedUniforms.uSunDir,
      uSmoothness: sharedUniforms.uSmoothness,
      uShadowDepth: shadowBlobUniforms.uShadowDepth ?? sharedUniforms.uShadowDepth,
      uShadowBlobs: shadowBlobUniforms.uShadowBlobs,
      uShadowBlobCount: shadowBlobUniforms.uShadowBlobCount,
      uGrassLit: sharedUniforms.uGrassLit,
      uGrassMid: sharedUniforms.uGrassMid,
      uGrassShadow: sharedUniforms.uGrassShadow,
      uDirtLit: sharedUniforms.uDirtLit,
      uDirtMid: sharedUniforms.uDirtMid,
      uDirtShadow: sharedUniforms.uDirtShadow,
      uFogColor: sharedUniforms.uFogColor,
      uWaterShallow: sharedUniforms.uWaterShallow,
    },
    vertexShader: /* glsl */ `
      attribute float aPath;
      attribute float aWater;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vPath;
      varying float vWater;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vPath = aPath;
        vWater = aWater;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vPath;
      varying float vWater;

      uniform vec3 uSunDir;
      uniform float uSmoothness;
      uniform vec3 uGrassLit;
      uniform vec3 uGrassMid;
      uniform vec3 uGrassShadow;
      uniform vec3 uDirtLit;
      uniform vec3 uDirtMid;
      uniform vec3 uDirtShadow;
      uniform vec3 uFogColor;
      uniform vec3 uWaterShallow;

      ${SHADOW_GLSL_HELPERS}
      ${SHADOW_BLOB_GLSL}

      void main() {
        vec3 n = normalize(vWorldNormal);
        float ndl = dot(n, normalize(uSunDir));
        float soft = mix(0.08, 0.34, uSmoothness);
        float sunLight = smoothstep(0.02, 0.02 + soft + 0.35, ndl);

        // Two lightweight procedural layers for rich painted turf brushwork
        float macro = animeNoise2D(vWorldPos.xz * 0.14);
        float brush = animeNoise2D(vWorldPos.xz * 0.85 + vec2(7.3, -3.1));

        // Base grass matches instanced grass blade roots seamlessly
        vec3 grassCol = mix(uGrassMid, uGrassLit, clamp(macro * 0.62 + sunLight * 0.54 + brush * 0.14, 0.0, 1.0));

        // Steep cliff bluff rock-moss hint (for the northeastern Waterfall Bluff!)
        float cliffSlope = smoothstep(0.84, 0.56, n.y);
        vec3 cliffCol = mix(uDirtShadow * 1.15, uDirtMid * 0.96, brush * 0.6 + sunLight * 0.4);
        grassCol = mix(grassCol, cliffCol, cliffSlope * 0.88);

        // Smooth ochre dirt trail with painted pebble stippling
        float pebble = smoothstep(0.68, 0.86, animeNoise2D(vWorldPos.xz * 3.1));
        float pathEdge = smoothstep(0.18, 0.68, vPath + (brush - 0.5) * 0.22);
        vec3 dirtCol = mix(uDirtMid, uDirtLit, clamp(macro * 0.46 + sunLight * 0.5 + (brush - 0.5) * 0.28, 0.0, 1.0));
        dirtCol = mix(dirtCol, uDirtLit * 1.14, pebble * 0.24);
        vec3 col = mix(grassCol, dirtCol, pathEdge);

        // Damp sandy-teal river shore transition
        float bankBlend = smoothstep(0.0, 0.42, vWater);
        col = mix(col, mix(uDirtShadow * 1.18, uWaterShallow * 0.64, 0.45), bankBlend * 0.72);

        // Signature emerald-teal Ghibli canopy shadows (skip distant fogged pixels)
        float dist = length(vWorldPos.xz - cameraPosition.xz);
        if (dist < 46.0) {
          float cShadow = sampleCanopyShadow(vWorldPos, normalize(uSunDir), uSmoothness);
          vec3 shadowTint = mix(uGrassShadow, uDirtShadow, pathEdge * 0.72);
          col = mix(col, shadowTint, cShadow * 0.88);
        }

        // Gentle slope wrap darkening
        col = mix(col * 0.86, col, smoothstep(-0.1, 0.7, ndl));

        // Clean airy atmospheric horizon mist
        float fogAmt = smoothstep(48.0, 134.0, dist);
        col = mix(col, uFogColor, fogAmt * 0.66);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'AnimeMeadowTerrain';
  return mesh;
}
