import * as THREE from 'three';
import { fbm3D, mulberry32 } from '../core/noise.js';
import { SHADOW_GLSL_HELPERS } from '../core/shadowSetup.js';

/**
 * High-smoothness procedural mossy anime boulder (detail=4 subdivision).
 * Rounded painted silhouettes matching references 1 & 3 with silky moss caps,
 * subtle teal bounce shading, and optional grounded contact AO shadow disc.
 */
export function createMossyRock({
  radius = 1.0,
  seed = 11,
  squashY = 0.74,
  stretchX = 1.16,
  sharedUniforms,
  shadowTexture = null,
} = {}) {
  const rand = mulberry32(seed);
  // Detail 4 -> silky smooth silhouettes with zero angular faceting even up close
  const geo = new THREE.IcosahedronGeometry(radius, 4);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();

  const ox = rand() * 50;
  const oy = rand() * 50;
  const oz = rand() * 50;

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    // Low-frequency smooth organic boulder shaping (no bumpy jagged noise)
    const n = fbm3D(v.x * 0.72 + ox, v.y * 0.72 + oy, v.z * 0.72 + oz, 3);
    const disp = 0.84 + n * 0.34;
    v.multiplyScalar(disp);

    if (v.y < -radius * 0.22) {
      v.y = -radius * 0.22 + (v.y + radius * 0.22) * 0.24;
    }

    v.x *= stretchX;
    v.y *= squashY;
    pos.setXYZ(i, v.x, v.y, v.z);
  }

  geo.computeVertexNormals();

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: sharedUniforms.uSunDir,
      uSmoothness: sharedUniforms.uSmoothness,
      uRockLit: sharedUniforms.uRockLit,
      uRockShade: sharedUniforms.uRockShade,
      uRockMoss: sharedUniforms.uRockMoss,
      uGrassShadow: sharedUniforms.uGrassShadow,
      uFogColor: sharedUniforms.uFogColor,
      uIsLab: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;

      void main() {
        vLocalPos = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;

      uniform vec3 uSunDir;
      uniform float uSmoothness;
      uniform vec3 uRockLit;
      uniform vec3 uRockShade;
      uniform vec3 uRockMoss;
      uniform vec3 uGrassShadow;
      uniform vec3 uFogColor;
      uniform float uIsLab;

      ${SHADOW_GLSL_HELPERS}

      void main() {
        vec3 n = normalize(vWorldNormal);
        vec3 sun = normalize(uSunDir);
        float ndl = dot(n, sun);

        float soft = mix(0.16, 0.48, uSmoothness);
        float lit = smoothstep(-0.22, -0.22 + soft + 0.36, ndl);

        // Gentle smooth painted brushwork tone variation
        float grain = animeFbm2D(vLocalPos.xz * 1.45 + vLocalPos.y * 1.1);
        float mossNoise = animeFbm2D(vWorldPos.xz * 1.05 + vec2(3.1, 8.7));

        vec3 baseCol = mix(uRockShade, uRockLit, clamp(lit * 0.86 + grain * 0.22, 0.0, 1.0));

        // Soft cool teal bounce on lower rock belly
        float bounce = smoothstep(-0.35, -0.92, n.y);
        baseCol = mix(baseCol, uGrassShadow * 0.92, bounce * 0.34);

        // Creamy smooth painted moss patches on upward shoulders
        float mossMask = smoothstep(0.32, 0.74, n.y + (mossNoise - 0.5) * 0.38);
        vec3 mossCol = mix(uRockMoss * 0.76, uRockMoss * 1.14, lit);
        baseCol = mix(baseCol, mossCol, mossMask * 0.86);

        // Subtle sunlit rim sheen
        float rim = smoothstep(0.62, 0.96, ndl) * smoothstep(0.08, 0.65, n.y);
        baseCol += vec3(0.08, 0.07, 0.04) * rim;

        float dist = length(vWorldPos.xz - cameraPosition.xz);
        float fogAmt = smoothstep(48.0, 134.0, dist) * (1.0 - uIsLab);
        baseCol = mix(baseCol, uFogColor, fogAmt * 0.65);

        gl_FragColor = vec4(baseCol, 1.0);
      }
    `,
  });

  if (!shadowTexture) {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = `MossyRock_${seed}`;
    return mesh;
  }

  const group = new THREE.Group();
  group.name = `MossyRock_${seed}`;
  const rockMesh = new THREE.Mesh(geo, mat);
  group.add(rockMesh);

  const shGeo = new THREE.PlaneGeometry(radius * stretchX * 2.55, radius * 2.45);
  shGeo.rotateX(-Math.PI / 2);
  const shMat = new THREE.MeshBasicMaterial({
    map: shadowTexture,
    transparent: true,
    depthWrite: false,
    opacity: 0.72,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const shMesh = new THREE.Mesh(shGeo, shMat);
  shMesh.position.y = -radius * squashY * 0.14;
  group.add(shMesh);

  group.userData.rockMaterial = mat;
  return group;
}
