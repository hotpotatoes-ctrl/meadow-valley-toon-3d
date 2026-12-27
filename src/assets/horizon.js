import * as THREE from 'three';
import { mulberry32, fbm2D } from '../core/noise.js';
import { SHADOW_GLSL_HELPERS } from '../core/shadowSetup.js';

/**
 * Broad 360° distant Ghibli horizon vista scaled around the 192x192 playable valley.
 * Low draw-call budget: only 7 draw calls for the ENTIRE horizon (3 hill rings + 1 treeline belt + 1 cloud bank mesh + 1 bird batch!).
 */

function createHillRing({ innerR, outerR, baseY, ampY, freq, seed, colorA, colorB, sharedUniforms, fogMix }) {
  const geo = new THREE.RingGeometry(innerR, outerR, 96, 6);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    const t = THREE.MathUtils.clamp((r - innerR) / (outerR - innerR), 0, 1);
    const ang = Math.atan2(z, x);
    const wave =
      fbm2D(Math.cos(ang) * freq + seed, Math.sin(ang) * freq - seed * 0.6, 2) * 0.72 +
      (Math.sin(ang * 3.0 + seed) * 0.5 + 0.5) * 0.28;
    pos.setY(i, baseY + Math.sin(t * Math.PI) * (0.35 + wave * 0.95) * ampY);
  }
  geo.computeVertexNormals();

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: sharedUniforms.uSunDir,
      uColorA: colorA,
      uColorB: colorB,
      uFogColor: sharedUniforms.uFogColor,
      uSkyHorizon: sharedUniforms.uSkyHorizon,
      uFogMix: { value: fogMix },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      uniform vec3 uSunDir;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      uniform vec3 uFogColor;
      uniform vec3 uSkyHorizon;
      uniform float uFogMix;
      ${SHADOW_GLSL_HELPERS}
      void main() {
        float ndl = dot(normalize(vWorldNormal), normalize(uSunDir)) * 0.5 + 0.5;
        float softBand = smoothstep(0.28, 0.78, ndl);
        float mottling = animeNoise2D(vWorldPos.xz * 0.024) * 0.2;
        vec3 col = mix(uColorA, uColorB, clamp(softBand + mottling, 0.0, 1.0));
        vec3 haze = mix(uFogColor, uSkyHorizon, 0.54);
        gl_FragColor = vec4(mix(col, haze, uFogMix), 1.0);
      }
    `,
  });

  return new THREE.Mesh(geo, mat);
}

function createDistantTreelineBelt(sharedUniforms, { count = 120, radius = 88, seed = 88 } = {}) {
  const rand = mulberry32(seed);
  const puffGeo = new THREE.IcosahedronGeometry(1, 1);

  const offsets = [];
  const scales = [];
  const tints = [];
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.06;
    const r = radius + (rand() - 0.5) * 11.0;
    const isTall = rand() > 0.56;
    const sx = isTall ? 3.2 + rand() * 1.4 : 4.8 + rand() * 2.2;
    const sy = isTall ? 6.8 + rand() * 2.8 : 4.2 + rand() * 1.8;
    const baseY = 5.4 + Math.sin(ang * 3.0 + 1.2) * 1.5 + (rand() - 0.5) * 0.9;
    offsets.push(Math.cos(ang) * r, baseY + sy * 0.48, Math.sin(ang) * r);
    scales.push(sx, sy, sx * (0.9 + rand() * 0.2));
    tints.push(rand());
  }

  const instGeo = new THREE.InstancedBufferGeometry();
  instGeo.index = puffGeo.index;
  instGeo.attributes.position = puffGeo.attributes.position;
  instGeo.attributes.normal = puffGeo.attributes.normal;
  instGeo.instanceCount = count;
  instGeo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(new Float32Array(offsets), 3));
  instGeo.setAttribute('aScale', new THREE.InstancedBufferAttribute(new Float32Array(scales), 3));
  instGeo.setAttribute('aTint', new THREE.InstancedBufferAttribute(new Float32Array(tints), 1));
  instGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 8, 0), radius + 24);

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: sharedUniforms.uSunDir,
      uFoliageDeep: sharedUniforms.uFoliageDeep,
      uFoliageMid: sharedUniforms.uFoliageMid,
      uFoliageTop: sharedUniforms.uFoliageTop,
      uFogColor: sharedUniforms.uFogColor,
      uSkyHorizon: sharedUniforms.uSkyHorizon,
    },
    vertexShader: /* glsl */ `
      attribute vec3 aOffset;
      attribute vec3 aScale;
      attribute float aTint;
      varying vec3 vNormal;
      varying float vHeight;
      varying float vTint;
      void main() {
        vNormal = normalize(normal);
        vHeight = clamp(position.y * 0.5 + 0.5, 0.0, 1.0);
        vTint = aTint;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position * aScale + aOffset, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vNormal;
      varying float vHeight;
      varying float vTint;
      uniform vec3 uSunDir;
      uniform vec3 uFoliageDeep;
      uniform vec3 uFoliageMid;
      uniform vec3 uFoliageTop;
      uniform vec3 uFogColor;
      uniform vec3 uSkyHorizon;
      void main() {
        float ndl = dot(normalize(vNormal), normalize(uSunDir)) * 0.5 + 0.5;
        float lit = smoothstep(0.24, 0.85, ndl * 0.6 + vHeight * 0.5);
        vec3 col = mix(uFoliageDeep, uFoliageMid, lit * 0.82);
        col = mix(col, uFoliageTop, smoothstep(0.68, 0.98, lit) * 0.42);
        col *= 0.94 + vTint * 0.1;
        gl_FragColor = vec4(mix(col, mix(uFogColor, uSkyHorizon, 0.48), 0.5), 1.0);
      }
    `,
  });
  return new THREE.Mesh(instGeo, mat);
}

/** Single-draw-call instanced cloud bank puffs around the far ridge */
function createDistantCloudBanks(sharedUniforms, seed = 404) {
  const rand = mulberry32(seed);
  const puffGeo = new THREE.IcosahedronGeometry(1, 1);
  const angles = [-1.55, -2.2, -0.78, 0.55, 1.85, 2.55];
  const count = angles.length * 5;

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uSunDir: sharedUniforms.uSunDir,
      uCloudLit: sharedUniforms.uCloudLit,
      uCloudShade: sharedUniforms.uCloudShade,
      uSkyHorizon: sharedUniforms.uSkyHorizon,
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying float vH;
      void main() {
        vNormal = normalize(mat3(instanceMatrix) * normal);
        vH = clamp(position.y * 0.5 + 0.5, 0.0, 1.0);
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vNormal;
      varying float vH;
      uniform vec3 uSunDir;
      uniform vec3 uCloudLit;
      uniform vec3 uCloudShade;
      uniform vec3 uSkyHorizon;
      void main() {
        float ndl = dot(normalize(vNormal), normalize(uSunDir)) * 0.5 + 0.5;
        vec3 col = mix(uCloudShade, uCloudLit, smoothstep(0.24, 0.84, ndl * 0.55 + vH * 0.55));
        col = mix(uSkyHorizon, col, smoothstep(0.05, 0.42, vH));
        gl_FragColor = vec4(col, 0.88);
      }
    `,
  });

  const inst = new THREE.InstancedMesh(puffGeo, mat, count);
  const dummy = new THREE.Object3D();
  const center = new THREE.Vector3();
  let idx = 0;

  angles.forEach((baseAng) => {
    const dist = 178 + rand() * 24;
    const baseY = 24 + rand() * 10;
    center.set(Math.cos(baseAng) * dist, baseY, Math.sin(baseAng) * dist);
    const yaw = Math.atan2(-center.x, -center.z);

    for (let i = 0; i < 5; i++) {
      const t = i - 2;
      const s = 17 + (2.5 - Math.abs(t)) * 6.4 + rand() * 3.5;
      const ox = t * 17.0;
      const oy = (2.2 - Math.abs(t)) * 4.0 + (rand() - 0.5) * 2.5;
      dummy.position.set(
        center.x + Math.cos(yaw) * ox,
        center.y + oy,
        center.z - Math.sin(yaw) * ox
      );
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(s * 1.28, s * 0.82, s * 0.65);
      dummy.updateMatrix();
      inst.setMatrixAt(idx++, dummy.matrix);
    }
  });
  return inst;
}

function createGlidingBirds(count = 14, seed = 515) {
  const rand = mulberry32(seed);
  const wingGeo = new THREE.BufferGeometry();
  wingGeo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      [0, 0, 0.08, -0.46, 0.16, -0.09, 0, 0.03, -0.1, 0, 0, 0.08, 0, 0.03, -0.1, 0.46, 0.16, -0.09],
      3
    )
  );
  const mat = new THREE.MeshBasicMaterial({ color: '#fafcff', side: THREE.DoubleSide });
  const inst = new THREE.InstancedMesh(wingGeo, mat, count);
  inst.frustumCulled = false;

  const meta = [];
  for (let i = 0; i < count; i++) {
    meta.push({
      radius: 36 + rand() * 44,
      height: 17 + rand() * 14,
      speed: 0.07 + rand() * 0.07,
      phase: rand() * Math.PI * 2,
      flapSpeed: 3.1 + rand() * 1.3,
      scale: 0.8 + rand() * 0.75,
    });
  }
  const dummy = new THREE.Object3D();
  const update = (elapsed) => {
    for (let i = 0; i < count; i++) {
      const b = meta[i];
      const a = elapsed * b.speed + b.phase;
      dummy.position.set(Math.cos(a) * b.radius, b.height + Math.sin(a * 2.0) * 1.1, Math.sin(a) * b.radius - 8);
      dummy.rotation.set(0, -a, 0);
      dummy.scale.set(b.scale, b.scale * (1.0 + Math.sin(elapsed * b.flapSpeed + b.phase) * 0.15), b.scale);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  };
  return { mesh: inst, update };
}

export function createHorizonVista({ sharedUniforms }) {
  const group = new THREE.Group();
  group.name = 'HorizonVistaGroup';

  group.add(
    createHillRing({
      innerR: 84, outerR: 138, baseY: 2.0, ampY: 16.5, freq: 2.1, seed: 14,
      colorA: sharedUniforms.uFoliageDeep, colorB: sharedUniforms.uGrassMid, sharedUniforms, fogMix: 0.36,
    }),
    createHillRing({
      innerR: 122, outerR: 188, baseY: 2.8, ampY: 28.0, freq: 1.8, seed: 37,
      colorA: sharedUniforms.uFoliageDeep, colorB: sharedUniforms.uSkyMid, sharedUniforms, fogMix: 0.58,
    }),
    createHillRing({
      innerR: 170, outerR: 252, baseY: 3.4, ampY: 44.0, freq: 1.4, seed: 71,
      colorA: sharedUniforms.uCloudShade, colorB: sharedUniforms.uSkyMid, sharedUniforms, fogMix: 0.74,
    }),
    createDistantTreelineBelt(sharedUniforms),
    createDistantCloudBanks(sharedUniforms)
  );

  const birds = createGlidingBirds(14, 515);
  group.add(birds.mesh);

  return { group, update: birds.update };
}
