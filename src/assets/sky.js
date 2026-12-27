import * as THREE from 'three';
import { SHADOW_GLSL_HELPERS } from '../core/shadowSetup.js';

/**
 * Silky cerulean anime sky dome with dual-layer drifting painterly cumulus clouds,
 * smooth anti-aliased edges, soft sun glow, and airy horizon mist.
 */
export function createAnimeSky({ sharedUniforms, radius = 150 } = {}) {
  const geo = new THREE.SphereGeometry(radius, 48, 32);

  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uSunDir: sharedUniforms.uSunDir,
      uSkyZenith: sharedUniforms.uSkyZenith,
      uSkyMid: sharedUniforms.uSkyMid,
      uSkyHorizon: sharedUniforms.uSkyHorizon,
      uCloudLit: sharedUniforms.uCloudLit,
      uCloudShade: sharedUniforms.uCloudShade,
      uSmoothness: sharedUniforms.uSmoothness,
      uWindStrength: sharedUniforms.uWindStrength,
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vWorldDir;
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSkyZenith;
      uniform vec3 uSkyMid;
      uniform vec3 uSkyHorizon;
      uniform vec3 uCloudLit;
      uniform vec3 uCloudShade;
      uniform float uSmoothness;
      uniform float uWindStrength;

      ${SHADOW_GLSL_HELPERS}

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);

        // Smooth three-stop cerulean anime sky gradient
        vec3 sky = mix(uSkyHorizon, uSkyMid, smoothstep(0.0, 0.30, h));
        sky = mix(sky, uSkyZenith, smoothstep(0.24, 0.88, h));

        // Soft glowing sun disc & warm atmospheric bloom
        vec3 sun = normalize(uSunDir);
        float sunAmt = max(dot(dir, sun), 0.0);
        sky += vec3(1.0, 0.96, 0.86) * pow(sunAmt, 10.0) * 0.22;
        sky += vec3(1.0, 0.99, 0.94) * smoothstep(0.9965, 0.9993, sunAmt) * 0.62;

        // Dual-layer silky drifting painted cumulus clouds
        if (dir.y > 0.025) {
          float drift = uTime * (0.008 + 0.012 * uWindStrength);
          vec2 uv = dir.xz / (dir.y + 0.28) * 1.05;

          // Far soft wispy layer
          vec2 pFar = uv * vec2(0.75, 0.62) + vec2(drift * 0.7, drift * 0.25);
          float farWisp = animeFbm2D(pFar + animeFbm2D(pFar * 1.4) * 0.55);
          float farMask = smoothstep(0.46, 0.78, farWisp) * smoothstep(0.03, 0.2, dir.y) * 0.45;
          sky = mix(sky, mix(uCloudShade, uCloudLit, 0.72), farMask);

          // Main billowing sunlit painted cumulus layer
          vec2 pMain = uv * vec2(0.92, 0.80) + vec2(drift * 1.15, drift * 0.32);
          float warp = animeFbm2D(pMain * 1.55 - vec2(drift * 0.4, -drift * 0.18));
          float cloudDensity = animeFbm2D(pMain + warp * 0.62) * 0.78 + warp * 0.22;

          float feather = mix(0.14, 0.30, uSmoothness);
          float cloudMask = smoothstep(0.49, 0.49 + feather, cloudDensity);
          cloudMask *= smoothstep(0.05, 0.25, dir.y) * smoothstep(1.0, 0.4, h * 0.5);

          float lightSample = animeFbm2D(pMain + sun.xz * 0.16);
          float shade = smoothstep(0.28, 0.76, cloudDensity - lightSample * 0.38 + 0.14);
          vec3 cCol = mix(uCloudLit, uCloudShade, shade * 0.52);
          cCol += vec3(0.12, 0.10, 0.06) * pow(sunAmt, 4.0);

          sky = mix(sky, cCol, cloudMask * 0.88);
        }

        // Smooth atmospheric horizon band
        sky = mix(uSkyHorizon, sky, smoothstep(-0.08, 0.05, dir.y));
        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'AnimeSkyDome';
  mesh.frustumCulled = false;
  return mesh;
}
