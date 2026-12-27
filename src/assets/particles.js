import * as THREE from 'three';
import { mulberry32 } from '../core/noise.js';
import { FLOWER_COLORS } from '../data/palettes.js';

/**
 * Gentle floating dandelion seeds, sun motes, and drifting pastel flower petals
 * that keep the meadow feeling serene, alive, and buttery smooth.
 */
export function createFloatingParticles({ sharedUniforms, count = 130, seed = 314 } = {}) {
  const rand = mulberry32(seed);
  const positions = new Float32Array(count * 3);
  const phases = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);

  const palette = ['#fffdf2', '#f7f9e8', ...FLOWER_COLORS.slice(1, 5)].map((c) => new THREE.Color(c));

  for (let i = 0; i < count; i++) {
    positions[i * 3 + 0] = (rand() - 0.5) * 34;
    positions[i * 3 + 1] = 0.8 + rand() * 8.5;
    positions[i * 3 + 2] = (rand() - 0.5) * 30 - 1.5;

    phases[i * 3 + 0] = rand() * Math.PI * 2;
    phases[i * 3 + 1] = 0.4 + rand() * 0.8;
    phases[i * 3 + 2] = rand();

    const c = rand() > 0.38 ? palette[0] : palette[Math.floor(rand() * palette.length)];
    colors[i * 3 + 0] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
    sizes[i] = 7.0 + rand() * 11.0;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uWindStrength: sharedUniforms.uWindStrength,
      uWindGust: sharedUniforms.uWindGust,
    },
    vertexShader: /* glsl */ `
      attribute vec3 aPhase;
      attribute vec3 aColor;
      attribute float aSize;
      uniform float uTime;
      uniform float uWindStrength;
      uniform float uWindGust;
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        vColor = aColor;
        float t = uTime * (0.45 + uWindStrength * 0.35) * aPhase.y + aPhase.x;
        vec3 p = position;
        p.x = mod(p.x + uTime * (0.4 + uWindStrength * 0.8 + uWindGust * 1.4) + 17.0, 34.0) - 17.0;
        p.y += sin(t * 1.4) * 0.48;
        p.z += cos(t * 0.9) * 0.55;

        vAlpha = 0.45 + 0.4 * sin(t * 2.1 + aPhase.z * 6.28);

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = aSize * (12.0 / max(-mv.z, 1.5));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        vec2 d = gl_PointCoord - 0.5;
        float r = length(d);
        if (r > 0.5) discard;
        float soft = smoothstep(0.5, 0.08, r);
        gl_FragColor = vec4(vColor, soft * vAlpha * 0.88);
      }
    `,
  });

  const points = new THREE.Points(geo, mat);
  points.name = 'FloatingMeadowParticles';
  points.frustumCulled = false;
  return points;
}
