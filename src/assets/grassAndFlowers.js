import * as THREE from 'three';
import { mulberry32 } from '../core/noise.js';
import { getTerrainHeight, getPathMask, getGrassDensity, streamFactor } from '../core/terrainField.js';
import { FLOWER_COLORS } from '../data/palettes.js';
import { SHADOW_GLSL_HELPERS } from '../core/shadowSetup.js';
import { SHADOW_BLOB_GLSL } from './terrain.js';

/** Smooth 4-segment curved tapered grass blade (20% lighter vertex count, silky bend) */
function buildCurvedBladeGeometry() {
  const segs = 4;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const width = (1.0 - Math.pow(t, 1.38)) * 0.095;
    const y = t;
    const curveZ = Math.pow(t, 1.85) * 0.18;
    if (i === segs) {
      positions.push(0, y, curveZ);
      uvs.push(0.5, 1.0);
    } else {
      positions.push(-width, y, curveZ, width, y, curveZ);
      uvs.push(0.0, t, 1.0, t);
    }
  }
  for (let i = 0; i < segs - 1; i++) {
    const a = i * 2;
    indices.push(a, a + 1, a + 3, a, a + 3, a + 2);
  }
  indices.push((segs - 1) * 2, (segs - 1) * 2 + 1, segs * 2);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/** Crisp non-intersecting 5-petal cupped wildflower with raised center cushion */
function buildWildflowerGeometry() {
  const positions = [];
  const colors = [];
  const heights = [];
  const pushTri = (a, b, c, mask, hA, hB, hC) => {
    positions.push(...a, ...b, ...c);
    for (let k = 0; k < 3; k++) colors.push(...mask);
    heights.push(hA, hB, hC);
  };

  pushTri([-0.018, 0, 0], [0.018, 0, 0], [0.042, 0.64, 0.03], [1, 0, 0], 0, 0, 1);
  pushTri([-0.018, 0, 0], [0.042, 0.64, 0.03], [0.018, 0.64, 0.016], [1, 0, 0], 0, 1, 1);
  pushTri([0.008, 0.14, 0.006], [0.115, 0.25, 0.04], [0.022, 0.29, 0.016], [1, 0, 0], 0.22, 0.36, 0.42);
  pushTri([-0.006, 0.16, 0.002], [-0.018, 0.3, -0.018], [-0.112, 0.25, 0.034], [1, 0, 0], 0.25, 0.44, 0.36);

  const hx = 0.034;
  const hy = 0.645;
  const hz = 0.026;
  for (let p = 0; p < 5; p++) {
    const ang = (p / 5) * Math.PI * 2 + 0.25;
    const dx = Math.cos(ang);
    const dz = Math.sin(ang);
    const tx = -dz;
    const tz = dx;
    const liftY = p * 0.002;
    const base = [hx + dx * 0.022, hy + liftY, hz + dz * 0.022];
    const ml = [hx + dx * 0.088 - tx * 0.068, hy + 0.056 + liftY, hz + dz * 0.088 - tz * 0.068];
    const mr = [hx + dx * 0.088 + tx * 0.068, hy + 0.056 + liftY, hz + dz * 0.088 + tz * 0.068];
    const tip = [hx + dx * 0.155, hy + 0.095 + liftY, hz + dz * 0.155];
    pushTri(base, mr, ml, [0, 1, 0], 1, 1, 1);
    pushTri(ml, mr, tip, [0, 1, 0], 1, 1, 1);
  }
  const cTop = [hx, hy + 0.066, hz];
  for (let p = 0; p < 5; p++) {
    const a0 = (p / 5) * Math.PI * 2;
    const a1 = ((p + 1) / 5) * Math.PI * 2;
    pushTri(cTop, [hx + Math.cos(a0) * 0.036, hy + 0.044, hz + Math.sin(a0) * 0.036], [hx + Math.cos(a1) * 0.036, hy + 0.044, hz + Math.sin(a1) * 0.036], [0, 0, 1], 1, 1, 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('aPartMask', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('aSway', new THREE.Float32BufferAttribute(heights, 1));
  return geo;
}

/**
 * Low-end-optimized instanced meadow grass & 7-color wildflowers.
 * Uses smart distance shadow early-out and dynamic `setDensityFactor(f)` for quality tiers!
 */
export function createGrassAndFlowers({
  sharedUniforms,
  shadowBlobUniforms,
  bladeCount = 15000,
  flowerCount = 1800,
  spreadRadius = 46,
  exclusions = [],
  seed = 777,
} = {}) {
  const rand = mulberry32(seed);
  const group = new THREE.Group();
  group.name = 'AnimeMeadowGrass';

  const isExcluded = (x, z) => {
    for (let i = 0; i < exclusions.length; i++) {
      const e = exclusions[i];
      const dx = x - e.x;
      const dz = z - e.z;
      if (dx * dx + dz * dz < e.r * e.r) return true;
    }
    return false;
  };

  const bladeGeo = buildCurvedBladeGeometry();
  const bladeMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uSunDir: sharedUniforms.uSunDir,
      uWindStrength: sharedUniforms.uWindStrength,
      uWindGust: sharedUniforms.uWindGust,
      uSmoothness: sharedUniforms.uSmoothness,
      uPointerWorld: sharedUniforms.uPointerWorld,
      uPointerActive: sharedUniforms.uPointerActive,
      uShadowDepth: sharedUniforms.uShadowDepth,
      uShadowBlobs: shadowBlobUniforms.uShadowBlobs,
      uShadowBlobCount: shadowBlobUniforms.uShadowBlobCount,
      uGrassLit: sharedUniforms.uGrassLit,
      uGrassMid: sharedUniforms.uGrassMid,
      uGrassShadow: sharedUniforms.uGrassShadow,
      uGrassTip: sharedUniforms.uGrassTip,
      uFogColor: sharedUniforms.uFogColor,
    },
    vertexShader: /* glsl */ `
      attribute vec3 aOffset;
      attribute vec2 aScale;
      attribute vec2 aMeta;
      uniform float uTime;
      uniform float uWindStrength;
      uniform float uWindGust;
      uniform vec3 uPointerWorld;
      uniform float uPointerActive;
      varying float vHeight;
      varying vec3 vWorldPos;
      varying float vTint;

      void main() {
        vHeight = uv.y;
        vTint = aMeta.y;
        vec3 p = vec3(position.x * aScale.x, position.y * aScale.y, position.z * aScale.x);
        float cs = cos(aMeta.x);
        float sn = sin(aMeta.x);
        vec3 wp = vec3(p.x * cs - p.z * sn, p.y, p.x * sn + p.z * cs) + aOffset;

        float bend = uv.y * uv.y;
        float windAmp = (0.11 + uWindStrength * 0.21 + uWindGust * 0.34);
        float wave = sin(uTime * (1.15 + uWindStrength * 0.35) + aOffset.x * 0.22 + aOffset.z * 0.19);
        wp.x += wave * windAmp * bend;
        wp.z += wave * 0.45 * windAmp * bend;

        if (uPointerActive > 0.01) {
          vec2 toB = wp.xz - uPointerWorld.xz;
          float d = length(toB);
          float push = (1.0 - smoothstep(0.0, 2.6, d)) * uPointerActive * bend * 0.58;
          vec2 dir = d > 0.001 ? toB / d : vec2(1.0, 0.0);
          wp.xz += dir * push;
          wp.y -= push * 0.32;
        }
        vec4 worldPos = modelMatrix * vec4(wp, 1.0);
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vHeight;
      varying vec3 vWorldPos;
      varying float vTint;
      uniform vec3 uSunDir;
      uniform float uSmoothness;
      uniform vec3 uGrassLit;
      uniform vec3 uGrassMid;
      uniform vec3 uGrassShadow;
      uniform vec3 uGrassTip;
      uniform vec3 uFogColor;
      ${SHADOW_GLSL_HELPERS}
      ${SHADOW_BLOB_GLSL}
      void main() {
        vec3 col = mix(
          mix(uGrassMid, uGrassLit, 0.62 + vTint * 0.24),
          mix(uGrassLit, uGrassTip, 0.56 + vTint * 0.22),
          smoothstep(0.06, 0.94, vHeight)
        );
        float dist = length(vWorldPos.xz - cameraPosition.xz);
        if (dist < 42.0) {
          float cs = sampleCanopyShadow(vWorldPos, normalize(uSunDir), uSmoothness);
          col = mix(col, mix(uGrassShadow * 0.95, uGrassShadow * 1.15, vHeight * 0.68), cs * 0.88);
        }
        gl_FragColor = vec4(mix(col, uFogColor, smoothstep(42.0, 96.0, dist) * 0.72), 1.0);
      }
    `,
  });

  const bOffsets = [];
  const bScales = [];
  const bMetas = [];
  let placed = 0;
  for (let i = 0; i < bladeCount * 4 && placed < bladeCount; i++) {
    const a = rand() * Math.PI * 2;
    const r = Math.pow(rand(), 0.72) * spreadRadius;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r - 4.0;
    if (streamFactor(x, z) < 0.24) continue;
    if (getPathMask(x, z) > 0.36 && rand() > 0.12) continue;
    if (isExcluded(x, z)) continue;
    if (rand() > getGrassDensity(x, z) + 0.18) continue;

    bOffsets.push(x, getTerrainHeight(x, z) - 0.045, z);
    // Slightly fuller blades further out to cover broader map with fewer total instances!
    const distBoost = 1.0 + Math.min(r / 48, 0.45);
    bScales.push((0.88 + rand() * 0.86) * distBoost, 0.38 + rand() * 0.56);
    bMetas.push(rand() * Math.PI * 2, (rand() - 0.5) * 0.75);
    placed++;
  }

  const instBlades = new THREE.InstancedBufferGeometry();
  instBlades.index = bladeGeo.index;
  instBlades.attributes.position = bladeGeo.attributes.position;
  instBlades.attributes.uv = bladeGeo.attributes.uv;
  instBlades.instanceCount = placed;
  instBlades.setAttribute('aOffset', new THREE.InstancedBufferAttribute(new Float32Array(bOffsets), 3));
  instBlades.setAttribute('aScale', new THREE.InstancedBufferAttribute(new Float32Array(bScales), 2));
  instBlades.setAttribute('aMeta', new THREE.InstancedBufferAttribute(new Float32Array(bMetas), 2));
  instBlades.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 2, -4), spreadRadius + 4);
  group.add(new THREE.Mesh(instBlades, bladeMat));

  // Wildflowers
  const flowerGeo = buildWildflowerGeometry();
  const flowerMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uSunDir: sharedUniforms.uSunDir,
      uWindStrength: sharedUniforms.uWindStrength,
      uWindGust: sharedUniforms.uWindGust,
      uSmoothness: sharedUniforms.uSmoothness,
      uShadowDepth: sharedUniforms.uShadowDepth,
      uShadowBlobs: shadowBlobUniforms.uShadowBlobs,
      uShadowBlobCount: shadowBlobUniforms.uShadowBlobCount,
      uGrassMid: sharedUniforms.uGrassMid,
      uGrassShadow: sharedUniforms.uGrassShadow,
      uFogColor: sharedUniforms.uFogColor,
    },
    vertexShader: /* glsl */ `
      attribute vec3 aPartMask;
      attribute float aSway;
      attribute vec3 aOffset;
      attribute vec2 aScale;
      attribute vec3 aPetalColor;
      uniform float uTime;
      uniform float uWindStrength;
      uniform float uWindGust;
      varying vec3 vPartMask;
      varying vec3 vPetalColor;
      varying vec3 vWorldPos;
      void main() {
        vPartMask = aPartMask;
        vPetalColor = aPetalColor;
        vec3 p = position * aScale.x;
        float cs = cos(aScale.y);
        float sn = sin(aScale.y);
        vec3 wp = vec3(p.x * cs - p.z * sn, p.y, p.x * sn + p.z * cs) + aOffset;
        float w = sin(uTime * (1.15 + uWindStrength * 0.35) + aOffset.x * 0.22 + aOffset.z * 0.19);
        float amp = (0.07 + uWindStrength * 0.14 + uWindGust * 0.22) * aSway * aSway;
        wp.x += w * amp;
        wp.z += w * 0.45 * amp;
        vec4 worldPos = modelMatrix * vec4(wp, 1.0);
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vPartMask;
      varying vec3 vPetalColor;
      varying vec3 vWorldPos;
      uniform vec3 uSunDir;
      uniform float uSmoothness;
      uniform vec3 uGrassMid;
      uniform vec3 uGrassShadow;
      uniform vec3 uFogColor;
      ${SHADOW_GLSL_HELPERS}
      ${SHADOW_BLOB_GLSL}
      void main() {
        vec3 col = uGrassMid * 0.96 * vPartMask.x + vPetalColor * vPartMask.y + vec3(0.98, 0.86, 0.28) * vPartMask.z;
        float dist = length(vWorldPos.xz - cameraPosition.xz);
        if (dist < 42.0) {
          float cs = sampleCanopyShadow(vWorldPos, normalize(uSunDir), uSmoothness);
          col = mix(col, mix(uGrassShadow, col * 0.72, 0.65), cs * 0.72);
        }
        gl_FragColor = vec4(mix(col, uFogColor, smoothstep(42.0, 96.0, dist) * 0.7), 1.0);
      }
    `,
  });

  const fOffsets = [];
  const fScales = [];
  const fColors = [];
  const pColors = FLOWER_COLORS.map((h) => new THREE.Color(h));
  let fPlaced = 0;
  for (let i = 0; i < flowerCount * 4 && fPlaced < flowerCount; i++) {
    const a = rand() * Math.PI * 2;
    const r = Math.pow(rand(), 0.74) * (spreadRadius * 0.96);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r - 4.0;
    if (streamFactor(x, z) < 0.35) continue;
    if (getPathMask(x, z) > 0.32 && rand() > 0.12) continue;
    if (isExcluded(x, z)) continue;
    const c = pColors[Math.floor(rand() * pColors.length)];
    fOffsets.push(x, getTerrainHeight(x, z) - 0.035, z);
    fScales.push(0.75 + rand() * 0.85, rand() * Math.PI * 2);
    fColors.push(c.r, c.g, c.b);
    fPlaced++;
  }

  const instFlowers = new THREE.InstancedBufferGeometry();
  instFlowers.attributes.position = flowerGeo.attributes.position;
  instFlowers.attributes.aPartMask = flowerGeo.attributes.aPartMask;
  instFlowers.attributes.aSway = flowerGeo.attributes.aSway;
  instFlowers.instanceCount = fPlaced;
  instFlowers.setAttribute('aOffset', new THREE.InstancedBufferAttribute(new Float32Array(fOffsets), 3));
  instFlowers.setAttribute('aScale', new THREE.InstancedBufferAttribute(new Float32Array(fScales), 2));
  instFlowers.setAttribute('aPetalColor', new THREE.InstancedBufferAttribute(new Float32Array(fColors), 3));
  instFlowers.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 2, -4), spreadRadius + 4);
  group.add(new THREE.Mesh(instFlowers, flowerMat));

  // Runtime quality tier scaler (instant zero-rebuild FPS tuning for low-end devices!)
  group.userData.setQualityRatio = (ratio) => {
    const clamped = Math.max(0.32, Math.min(1.0, ratio));
    instBlades.instanceCount = Math.round(placed * clamped);
    instFlowers.instanceCount = Math.round(fPlaced * Math.min(1.0, clamped + 0.12));
  };

  return group;
}
