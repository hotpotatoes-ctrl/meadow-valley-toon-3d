import * as THREE from 'three';
import { WATER_LEVEL } from '../core/terrainField.js';
import { SHADOW_GLSL_HELPERS } from '../core/shadowSetup.js';

/**
 * Animated anime-toon terraced waterfall tumbling off the northeastern cliff bluff
 * into the upstream bend of the caustic river (only 3 draw calls total!).
 */
export function createAnimeWaterfall({ sharedUniforms, position = [11.6, 0, -29.2] } = {}) {
  const group = new THREE.Group();
  group.name = 'AnimeWaterfall';
  group.position.set(position[0], WATER_LEVEL, position[2]);
  group.rotation.y = -0.18;

  // Smooth curved water sheet geometry dropping from bluff crest (y=6.6) to lagoon (y=-0.1)
  const sheetGeo = new THREE.PlaneGeometry(5.6, 7.6, 12, 20);
  const pos = sheetGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const v = pos.getY(i); // -3.8..+3.8
    const t = 1.0 - (v + 3.8) / 7.6; // 0 top -> 1 bottom
    const forwardZ = Math.pow(t, 0.72) * 2.85;
    pos.setZ(i, forwardZ);
    pos.setY(i, (1.0 - t) * 6.45 - 0.15);
  }
  sheetGeo.computeVertexNormals();

  const sheetMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uWaterDeep: sharedUniforms.uWaterDeep,
      uWaterShallow: sharedUniforms.uWaterShallow,
      uWaterCaustic: sharedUniforms.uWaterCaustic,
      uFogColor: sharedUniforms.uFogColor,
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      uniform float uTime;
      uniform vec3 uWaterDeep;
      uniform vec3 uWaterShallow;
      uniform vec3 uWaterCaustic;
      uniform vec3 uFogColor;
      ${SHADOW_GLSL_HELPERS}

      void main() {
        // Scrolling crisp anime waterfall streaks
        float s1 = animeNoise2D(vec2(vUv.x * 7.5, vUv.y * 2.8 + uTime * 1.45));
        float s2 = animeNoise2D(vec2(vUv.x * 13.0 + 2.1, vUv.y * 4.2 + uTime * 2.15));
        float streaks = smoothstep(0.45, 0.78, s1 * 0.65 + s2 * 0.45);

        vec3 base = mix(uWaterDeep, uWaterShallow, 0.45 + vUv.y * 0.35);
        vec3 col = mix(base, uWaterCaustic, streaks * 0.8);

        // Bright white lip crest at top and frothy splash band at bottom
        float topFoam = smoothstep(0.84, 0.99, vUv.y);
        float botFoam = 1.0 - smoothstep(0.0, 0.28, vUv.y);
        col = mix(col, uWaterCaustic, max(topFoam * 0.85, botFoam * 0.95));

        float sideFade = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
        float dist = length(vWorldPos.xz - cameraPosition.xz);
        col = mix(col, uFogColor, smoothstep(48.0, 134.0, dist) * 0.65);

        gl_FragColor = vec4(col, sideFade * 0.94);
      }
    `,
  });

  const sheet = new THREE.Mesh(sheetGeo, sheetMat);
  sheet.renderOrder = 3;
  group.add(sheet);

  // Soft rising splash mist puffs at base (1 single InstancedMesh draw call!)
  const mistGeo = new THREE.SphereGeometry(0.85, 10, 8);
  const mistMat = new THREE.MeshBasicMaterial({
    color: '#eefaff',
    transparent: true,
    opacity: 0.64,
    depthWrite: false,
  });
  const mistCount = 9;
  const mistInst = new THREE.InstancedMesh(mistGeo, mistMat, mistCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < mistCount; i++) {
    dummy.position.set(-2.4 + (i / (mistCount - 1)) * 4.8, 0.35 + (i % 2) * 0.28, 2.85 + Math.sin(i * 1.9) * 0.45);
    dummy.scale.set(1.15 + (i % 3) * 0.2, 0.72, 0.95);
    dummy.updateMatrix();
    mistInst.setMatrixAt(i, dummy.matrix);
  }
  mistInst.renderOrder = 4;
  group.add(mistInst);

  // Crisp flat plunge-pool foam ring
  const ringGeo = new THREE.CircleGeometry(3.5, 24);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: '#f2fbff',
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.position.set(0, 0.05, 3.0);
  ring.scale.set(1.25, 1, 0.65);
  group.add(ring);

  const update = (elapsed) => {
    mistInst.position.y = Math.sin(elapsed * 2.1) * 0.12;
    ring.scale.x = 1.2 + Math.sin(elapsed * 2.4) * 0.08;
    ring.scale.z = 0.62 + Math.cos(elapsed * 2.1) * 0.05;
  };

  return { group, update };
}
