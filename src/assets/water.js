import * as THREE from 'three';
import { getWaterDepth, WATER_LEVEL } from '../core/terrainField.js';
import { SHADOW_GLSL_HELPERS } from '../core/shadowSetup.js';

/**
 * Low-end-friendly, razor-smooth sky-blue anime river / lagoon shader.
 * Early-discards dry land pixels before Voronoi evaluation and uses screen-space AA
 * caustic ribbons (`fwidth`) with zero shoreline Z-fighting.
 */
export function createCausticWater({
  sharedUniforms,
  width = 116,
  length = 116,
  segments = 112,
} = {}) {
  const geo = new THREE.PlaneGeometry(width, length, segments, segments);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const depthAttr = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    depthAttr[i] = getWaterDepth(pos.getX(i), pos.getZ(i));
  }
  geo.setAttribute('aDepth', new THREE.BufferAttribute(depthAttr, 1));

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uWindStrength: sharedUniforms.uWindStrength,
      uSmoothness: sharedUniforms.uSmoothness,
      uWaterDeep: sharedUniforms.uWaterDeep,
      uWaterShallow: sharedUniforms.uWaterShallow,
      uWaterCaustic: sharedUniforms.uWaterCaustic,
      uWaterSparkle: sharedUniforms.uWaterSparkle,
      uFogColor: sharedUniforms.uFogColor,
    },
    vertexShader: /* glsl */ `
      attribute float aDepth;
      uniform float uTime;
      uniform float uWindStrength;
      varying vec3 vWorldPos;
      varying float vDepth;

      void main() {
        vDepth = aDepth;
        vec3 p = position;
        float swell = sin(p.x * 0.65 + uTime * 1.0) * cos(p.z * 0.58 - uTime * 0.8) * 0.018;
        p.y += swell * (0.4 + uWindStrength * 0.45) * smoothstep(0.18, 0.55, aDepth);
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying float vDepth;

      uniform float uTime;
      uniform float uWindStrength;
      uniform float uSmoothness;
      uniform vec3 uWaterDeep;
      uniform vec3 uWaterShallow;
      uniform vec3 uWaterCaustic;
      uniform vec3 uWaterSparkle;
      uniform vec3 uFogColor;

      ${SHADOW_GLSL_HELPERS}

      vec2 hash22(vec2 p) {
        p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
        return fract(sin(p) * 43758.5453);
      }

      float voronoiEdge(vec2 uv, float phase) {
        vec2 n = floor(uv);
        vec2 f = fract(uv);
        float md1 = 8.0;
        float md2 = 8.0;
        for (int j = -1; j <= 1; j++) {
          for (int i = -1; i <= 1; i++) {
            vec2 g = vec2(float(i), float(j));
            vec2 o = hash22(n + g);
            o = 0.5 + 0.38 * sin(phase + 6.2831 * o);
            vec2 r = g + o - f;
            float d = dot(r, r);
            if (d < md1) {
              md2 = md1;
              md1 = d;
            } else if (d < md2) {
              md2 = d;
            }
          }
        }
        return sqrt(md2) - sqrt(md1);
      }

      float starSparkle(vec2 uv, float t) {
        vec2 cell = floor(uv);
        vec2 f = fract(uv) - 0.5;
        vec2 rnd = hash22(cell);
        vec2 d = f - (rnd - 0.5) * 0.56;
        float life = sin(t * (1.2 + rnd.x * 1.4) + rnd.y * 6.2831);
        float twinkle = smoothstep(0.6, 0.99, life);
        if (twinkle < 0.01) return 0.0;
        float ax = abs(d.x) * 2.2;
        float ay = abs(d.y) * 2.2;
        return (exp(-ax * 7.0) * exp(-ay * 38.0) + exp(-ay * 7.0) * exp(-ax * 38.0) + exp(-length(d) * 16.0) * 0.85) * twinkle;
      }

      void main() {
        if (vDepth < 0.01) discard;

        float camDist = length(vWorldPos.xz - cameraPosition.xz);
        float detailFade = 1.0 - smoothstep(38.0, 86.0, camDist);

        float speed = 0.38 + uWindStrength * 0.3;
        vec2 flow = vWorldPos.xz * 0.45 + vec2(uTime * 0.1 * speed, uTime * 0.065 * speed);

        vec3 waterCol = mix(uWaterShallow, uWaterDeep, smoothstep(0.10, 0.72, vDepth));

        // Only evaluate Voronoi caustics & sparkles when close enough to see them cleanly
        if (detailFade > 0.02) {
          vec2 warp = vec2(
            animeNoise2D(flow * 0.95 + vec2(uTime * 0.11, 0.0)),
            animeNoise2D(flow * 0.95 + vec2(3.7, -uTime * 0.1))
          ) - 0.5;
          vec2 cUv = flow + warp * 0.38;

          float e1 = voronoiEdge(cUv * 0.96, uTime * 0.48);
          float aa = max(fwidth(e1) * 1.6, 0.015);
          float lw = mix(0.068, 0.135, uSmoothness) + aa;
          float web1 = 1.0 - smoothstep(0.0, lw, e1);
          float ribbon = smoothstep(0.32, 0.74, animeNoise2D(cUv * 0.75 + vec2(0.0, -uTime * 0.07)));

          waterCol = mix(waterCol, uWaterDeep * 0.88, ribbon * 0.2);
          waterCol = mix(waterCol, uWaterCaustic, web1 * 0.62 * detailFade);

          float sp = starSparkle(vWorldPos.xz * 0.85 + vec2(0.2, 0.5), uTime * 0.95);
          waterCol = mix(waterCol, uWaterSparkle, clamp(sp * smoothstep(0.16, 0.42, vDepth) * detailFade, 0.0, 0.95));
        }

        // Crisp double-ring shoreline foam
        float foamNoise = animeNoise2D(vWorldPos.xz * 1.8 + vec2(uTime * 0.2, 0.0));
        float shoreFoam = (1.0 - smoothstep(0.04, 0.24 + foamNoise * 0.08, vDepth)) * 0.78;
        waterCol = mix(waterCol, uWaterCaustic, shoreFoam * 0.82);

        float fogAmt = smoothstep(48.0, 134.0, camDist);
        waterCol = mix(waterCol, uFogColor, fogAmt * 0.66);

        float alpha = smoothstep(0.01, 0.22, vDepth) * 0.94;
        gl_FragColor = vec4(waterCol, alpha);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = WATER_LEVEL;
  mesh.renderOrder = 2;
  mesh.name = 'AnimeCausticRiver';
  return mesh;
}
