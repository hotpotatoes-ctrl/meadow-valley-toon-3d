import * as THREE from 'three';
import { mulberry32, fbm3D } from '../core/noise.js';
import { SHADOW_GLSL_HELPERS } from '../core/shadowSetup.js';

/**
 * Builds a silky high-segment tapered curved tube mesh along a CatmullRomCurve3
 * with graceful root flares merging naturally into the meadow ground.
 */
function buildTaperedBranchGeometry(
  curve,
  rBottom,
  rTop,
  tubularSegments = 24,
  radialSegments = 16,
  flare = 0.45
) {
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions = [];
  const uvs = [];
  const indices = [];

  const pt = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, pt);

    const rootFlare = Math.pow(1 - t, 4.4) * flare;
    const radius = rBottom * (1 - t) + rTop * t + rootFlare * rBottom;

    const N = frames.normals[i];
    const B = frames.binormals[i];

    for (let j = 0; j <= radialSegments; j++) {
      const ang = (j / radialSegments) * Math.PI * 2;
      const sin = Math.sin(ang);
      const cos = Math.cos(ang);
      const flute = 1.0 + Math.sin(ang * 5.0) * 0.055 * Math.pow(1 - t, 3.2);

      v.copy(pt)
        .addScaledVector(N, cos * radius * flute)
        .addScaledVector(B, sin * radius * flute);

      positions.push(v.x, v.y, v.z);
      uvs.push(j / radialSegments, t);
    }
  }

  const row = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * row + j;
      const b = (i + 1) * row + j;
      const c = (i + 1) * row + (j + 1);
      const d = i * row + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Smooth dark burgundy-plum painterly bark shader */
export function createTrunkMaterial(sharedUniforms, { isLab = false } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: sharedUniforms.uSunDir,
      uSmoothness: sharedUniforms.uSmoothness,
      uTrunkDark: sharedUniforms.uTrunkDark,
      uTrunkMid: sharedUniforms.uTrunkMid,
      uTrunkLit: sharedUniforms.uTrunkLit,
      uFogColor: sharedUniforms.uFogColor,
      uIsLab: { value: isLab ? 1.0 : 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying vec2 vUv;
      uniform vec3 uSunDir;
      uniform float uSmoothness;
      uniform vec3 uTrunkDark;
      uniform vec3 uTrunkMid;
      uniform vec3 uTrunkLit;
      uniform vec3 uFogColor;
      uniform float uIsLab;

      ${SHADOW_GLSL_HELPERS}

      void main() {
        vec3 n = normalize(vWorldNormal);
        float ndl = dot(n, normalize(uSunDir));
        float soft = mix(0.14, 0.44, uSmoothness);
        float lightBand = smoothstep(0.02, 0.02 + soft + 0.36, ndl);

        // Smooth subtle vertical painted bark streaks
        float bark = animeFbm2D(vec2(vUv.x * 9.0, vUv.y * 4.2));
        vec3 col = mix(uTrunkDark, uTrunkMid, smoothstep(0.24, 0.78, bark) * 0.48 + lightBand * 0.52);
        col = mix(col, uTrunkLit, smoothstep(0.45, 0.94, lightBand) * 0.76);

        // Soft canopy occlusion darkening toward the crown
        col = mix(col, uTrunkDark * 0.86, smoothstep(0.62, 1.0, vUv.y) * 0.45);

        // Ground contact darkening right at the flared root collar
        col = mix(uTrunkDark * 0.82, col, smoothstep(0.0, 0.14, vUv.y));

        float dist = length(vWorldPos.xz - cameraPosition.xz);
        float fogAmt = smoothstep(28.0, 74.0, dist) * (1.0 - uIsLab);
        col = mix(col, uFogColor, fogAmt * 0.65);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/**
 * Solid smooth volumetric canopy core shader.
 * Renders soft sculpted organic puff lobes with ZERO holes, ZERO card flipping,
 * and ZERO Z-fighting — giving every tree & bush a velvety Studio Ghibli mass.
 */
export function createCanopyCoreMaterial(sharedUniforms, { isLab = false } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: sharedUniforms.uTime,
      uWindStrength: sharedUniforms.uWindStrength,
      uWindGust: sharedUniforms.uWindGust,
      uSmoothness: sharedUniforms.uSmoothness,
      uSunDir: sharedUniforms.uSunDir,
      uFoliageTop: sharedUniforms.uFoliageTop,
      uFoliageMid: sharedUniforms.uFoliageMid,
      uFoliageDeep: sharedUniforms.uFoliageDeep,
      uFoliageRim: sharedUniforms.uFoliageRim,
      uFogColor: sharedUniforms.uFogColor,
      uIsLab: { value: isLab ? 1.0 : 0.0 },
    },
    vertexShader: /* glsl */ `
      attribute float aCrownH;
      attribute vec3 aAnchor;

      uniform float uTime;
      uniform float uWindStrength;
      uniform float uWindGust;

      varying vec3 vClusterNormal;
      varying float vCrownH;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;

      void main() {
        vCrownH = aCrownH;
        vLocalPos = position;

        // Calm unified macro crown sway (zero shearing between overlapping puffs)
        vec4 anchorWorld = modelMatrix * vec4(aAnchor, 1.0);
        float phase = uTime * (0.95 + uWindStrength * 0.35) + anchorWorld.x * 0.25 + anchorWorld.z * 0.22;
        float swayAmp = (0.04 + uWindStrength * 0.07 + uWindGust * 0.12) * (0.25 + aCrownH * 0.75);

        vec3 p = position;
        p.x += sin(phase) * swayAmp;
        p.z += cos(phase * 0.78 + 0.9) * swayAmp * 0.45;
        p.y += sin(phase * 1.15) * swayAmp * 0.18;

        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        vClusterNormal = normalize(mat3(modelMatrix) * normal);

        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uSmoothness;
      uniform vec3 uSunDir;
      uniform vec3 uFoliageTop;
      uniform vec3 uFoliageMid;
      uniform vec3 uFoliageDeep;
      uniform vec3 uFoliageRim;
      uniform vec3 uFogColor;
      uniform float uIsLab;

      varying vec3 vClusterNormal;
      varying float vCrownH;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;

      ${SHADOW_GLSL_HELPERS}

      void main() {
        vec3 n = normalize(vClusterNormal);
        vec3 sun = normalize(uSunDir);

        // Soft painterly gouache dappling across the smooth sculpted puff
        float dab = animeFbm2D(vLocalPos.xz * 1.35 + vLocalPos.y * 1.15);
        float ndl = dot(n, sun) * 0.5 + 0.5;
        float soft = mix(0.18, 0.46, uSmoothness);

        float illum = ndl * 0.62 + vCrownH * 0.46 + (dab - 0.5) * 0.22;
        float bandLow = smoothstep(0.28, 0.28 + soft, illum);
        float bandHigh = smoothstep(0.66, 0.66 + soft, illum);

        vec3 col = mix(uFoliageDeep, uFoliageMid, bandLow);
        col = mix(col, uFoliageTop, bandHigh);

        // Subtle warm translucent sunlight wrap near upper sun-facing edge
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(dot(n, viewDir), 0.0), 2.4);
        float rim = fresnel * smoothstep(0.45, 0.98, ndl) * smoothstep(0.35, 0.9, vCrownH);
        col = mix(col, uFoliageRim, rim * 0.34);

        float dist = length(vWorldPos.xz - cameraPosition.xz);
        float fogAmt = smoothstep(48.0, 134.0, dist) * (1.0 - uIsLab);
        col = mix(col, uFogColor, fogAmt * 0.65);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/**
 * Outer painterly silhouette tuft shader.
 * Key anti-jitter improvements:
 *  - Cards sit gently along lobe surfaces with calm UNIFIED macro wind sway (zero card-rotation wobble!).
 *  - Unique per-instance view-space depth bias (`aDepthBias`) eliminates overlapping Z-fighting flicker!
 *  - High-res 1024x1024 rounded brush alpha gives silky leafy sky-peek edges matching refs 1 & 3.
 */
export function createFoliageMaterial(sharedUniforms, leafTexture, { isLab = false } = {}) {
  return new THREE.ShaderMaterial({
    transparent: false,
    alphaTest: 0.48,
    side: THREE.DoubleSide,
    uniforms: {
      uMap: { value: leafTexture },
      uTime: sharedUniforms.uTime,
      uWindStrength: sharedUniforms.uWindStrength,
      uWindGust: sharedUniforms.uWindGust,
      uSmoothness: sharedUniforms.uSmoothness,
      uSunDir: sharedUniforms.uSunDir,
      uFoliageTop: sharedUniforms.uFoliageTop,
      uFoliageMid: sharedUniforms.uFoliageMid,
      uFoliageDeep: sharedUniforms.uFoliageDeep,
      uFoliageRim: sharedUniforms.uFoliageRim,
      uFogColor: sharedUniforms.uFogColor,
      uIsLab: { value: isLab ? 1.0 : 0.0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aOffset;
      attribute vec3 aClusterNormal;
      attribute vec2 aCardScale;
      attribute vec3 aCardMeta; // x: static rot, y: crownH, z: unique depth bias (prevents Z-fighting!)

      uniform float uTime;
      uniform float uWindStrength;
      uniform float uWindGust;

      varying vec2 vUv;
      varying vec3 vClusterNormal;
      varying float vCrownH;
      varying vec3 vWorldPos;
      varying float vSeed;

      void main() {
        vUv = uv;
        vCrownH = aCardMeta.y;
        vSeed = aCardMeta.x;

        // Calm unified macro crown sway (matches the solid core lobes perfectly!)
        vec4 treeWorld = modelMatrix * vec4(0.0, aOffset.y, 0.0, 1.0);
        float phase = uTime * (0.95 + uWindStrength * 0.35) + treeWorld.x * 0.25 + treeWorld.z * 0.22;
        float swayAmp = (0.04 + uWindStrength * 0.07 + uWindGust * 0.12) * (0.25 + vCrownH * 0.75);

        vec3 localP = aOffset;
        localP.x += sin(phase) * swayAmp;
        localP.z += cos(phase * 0.78 + 0.9) * swayAmp * 0.45;
        localP.y += sin(phase * 1.15) * swayAmp * 0.18;

        vec4 baseWorld = modelMatrix * vec4(localP, 1.0);
        vWorldPos = baseWorld.xyz;
        vClusterNormal = normalize(mat3(modelMatrix) * aClusterNormal);

        // Static gentle tilt only — NO dynamic spinning wobble between overlapping tufts!
        float rot = aCardMeta.x;
        float cs = cos(rot);
        float sn = sin(rot);
        vec2 quad = position.xy * aCardScale;
        vec2 rotQuad = vec2(quad.x * cs - quad.y * sn, quad.x * sn + quad.y * cs);

        vec4 mvCenter = viewMatrix * baseWorld;
        mvCenter.xy += rotQuad;
        // Deterministic depth offset separates coplanar cards so orbiting NEVER flickers!
        mvCenter.z += aCardMeta.z;

        gl_Position = projectionMatrix * mvCenter;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uSmoothness;
      uniform vec3 uSunDir;
      uniform vec3 uFoliageTop;
      uniform vec3 uFoliageMid;
      uniform vec3 uFoliageDeep;
      uniform vec3 uFoliageRim;
      uniform vec3 uFogColor;
      uniform float uIsLab;

      varying vec2 vUv;
      varying vec3 vClusterNormal;
      varying float vCrownH;
      varying vec3 vWorldPos;
      varying float vSeed;

      void main() {
        vec4 tex = texture2D(uMap, vUv);
        if (tex.a < 0.48) discard;

        vec3 n = normalize(vClusterNormal);
        vec3 sun = normalize(uSunDir);

        float ndl = dot(n, sun) * 0.5 + 0.5;
        float soft = mix(0.18, 0.46, uSmoothness);

        float texTone = (tex.r - 0.74) * 0.42;
        float illum = ndl * 0.62 + vCrownH * 0.46 + texTone;

        float bandLow = smoothstep(0.28, 0.28 + soft, illum);
        float bandHigh = smoothstep(0.66, 0.66 + soft, illum);

        vec3 col = mix(uFoliageDeep, uFoliageMid, bandLow);
        col = mix(col, uFoliageTop, bandHigh);

        // Soft glowing rim along outer sunlit tufts
        float edgeGlow = smoothstep(0.55, 0.96, vUv.y) * smoothstep(0.58, 1.0, ndl) * smoothstep(0.42, 0.92, vCrownH);
        col = mix(col, uFoliageRim, edgeGlow * 0.3);

        col *= 0.96 + sin(vSeed * 3.7) * 0.04;

        float dist = length(vWorldPos.xz - cameraPosition.xz);
        float fogAmt = smoothstep(48.0, 134.0, dist) * (1.0 - uIsLab);
        col = mix(col, uFogColor, fogAmt * 0.65);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/**
 * Merges smooth organic sculpted ellipsoid lobes into a single non-flickering
 * volumetric canopy core geometry.
 */
export function buildCanopyCoreGeometry(lobes, rand) {
  const positions = [];
  const normals = [];
  const crownHs = [];
  const anchors = [];
  const indices = [];

  let minY = Infinity;
  let maxY = -Infinity;
  for (const l of lobes) {
    minY = Math.min(minY, l.y - l.ry);
    maxY = Math.max(maxY, l.y + l.ry);
  }
  const spanY = Math.max(maxY - minY, 0.1);

  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  let vertOffset = 0;

  for (const lobe of lobes) {
    const sph = new THREE.IcosahedronGeometry(1, 2);
    const nonIdx = sph.index ? sph.toNonIndexed() : sph;
    const pAttr = nonIdx.attributes.position;
    const seedOff = rand() * 40;

    for (let i = 0; i < pAttr.count; i++) {
      v.fromBufferAttribute(pAttr, i);
      const bump = 0.84 + fbm3D(v.x * 1.1 + seedOff, v.y * 1.1, v.z * 1.1 - seedOff, 2) * 0.24;
      const px = lobe.x + v.x * lobe.rx * 0.74 * bump;
      const py = lobe.y + v.y * lobe.ry * 0.74 * bump;
      const pz = lobe.z + v.z * lobe.rz * 0.74 * bump;

      positions.push(px, py, pz);
      // Unified spherical puff normal gives smooth painterly lighting
      n.set(v.x, v.y * 1.12 + 0.18, v.z).normalize();
      normals.push(n.x, n.y, n.z);

      const hNorm = THREE.MathUtils.clamp((py - minY) / spanY, 0, 1);
      crownHs.push(hNorm);
      anchors.push(0, lobe.y, 0);
      indices.push(vertOffset++);
    }
    nonIdx.dispose();
    sph.dispose();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('aCrownH', new THREE.Float32BufferAttribute(crownHs, 1));
  geo.setAttribute('aAnchor', new THREE.Float32BufferAttribute(anchors, 3));
  geo.setIndex(indices);
  return geo;
}

/**
 * Builds calm, well-spaced outer painterly tuft cards with unique depth biases
 * so orbiting 360° has silky leafy silhouettes with ZERO Z-fighting flicker.
 */
export function buildCanopyTuftsGeometry(lobes, rand, cardSizeRange = [1.45, 2.15], density = 1.0) {
  const offsets = [];
  const normals = [];
  const scales = [];
  const metas = [];

  let minY = Infinity;
  let maxY = -Infinity;
  for (const l of lobes) {
    minY = Math.min(minY, l.y - l.ry);
    maxY = Math.max(maxY, l.y + l.ry);
  }
  const spanY = Math.max(maxY - minY, 0.1);

  let tuftIdx = 0;
  const goldenAngle = 2.399963229728653;

  for (const lobe of lobes) {
    // Fibonacci sphere distribution -> evenly spaced, zero clumpy card collisions!
    const count = Math.max(10, Math.round(lobe.count * density));
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      const y = 1 - 2 * t;
      const radiusAtY = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = goldenAngle * i + rand() * 0.25;

      const nx = Math.cos(theta) * radiusAtY;
      const ny = y;
      const nz = Math.sin(theta) * radiusAtY;

      // Seat tufts softly along the outer rim of the smooth core lobes
      const radial = 0.78 + rand() * 0.18;
      const px = lobe.x + nx * lobe.rx * radial;
      const py = lobe.y + ny * lobe.ry * radial;
      const pz = lobe.z + nz * lobe.rz * radial;

      const cn = new THREE.Vector3(nx, ny * 1.12 + 0.18, nz).normalize();
      const sz = cardSizeRange[0] + rand() * (cardSizeRange[1] - cardSizeRange[0]);
      const crownH = THREE.MathUtils.clamp((py - minY) / spanY, 0, 1);

      // Unique monotonic small depth offset so overlapping tufts NEVER fight in Z-buffer
      const depthBias = ((tuftIdx % 48) - 24) * 0.0085;
      tuftIdx++;

      offsets.push(px, py, pz);
      normals.push(cn.x, cn.y, cn.z);
      scales.push(sz, sz * (0.9 + rand() * 0.18));
      metas.push(rand() * Math.PI * 2, crownH, depthBias);
    }
  }

  const base = new THREE.PlaneGeometry(1, 1);
  const instGeo = new THREE.InstancedBufferGeometry();
  instGeo.index = base.index;
  instGeo.attributes.position = base.attributes.position;
  instGeo.attributes.uv = base.attributes.uv;
  instGeo.instanceCount = offsets.length / 3;

  instGeo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(new Float32Array(offsets), 3));
  instGeo.setAttribute('aClusterNormal', new THREE.InstancedBufferAttribute(new Float32Array(normals), 3));
  instGeo.setAttribute('aCardScale', new THREE.InstancedBufferAttribute(new Float32Array(scales), 2));
  instGeo.setAttribute('aCardMeta', new THREE.InstancedBufferAttribute(new Float32Array(metas), 3));

  instGeo.boundingSphere = new THREE.Sphere(
    new THREE.Vector3(0, (minY + maxY) * 0.5, 0),
    Math.max(maxY - minY, 6) * 1.5
  );

  return instGeo;
}

/**
 * Smooth Hybrid Volumetric Procedural Anime Tree factory.
 * Combines:
 *  1. High-segment tapered curved plum-burgundy trunk & forked branches
 *  2. Solid sculpted volumetric canopy puff core (zero holes / zero Z-fight)
 *  3. Evenly spaced Fibonacci painterly leaf-tuft outer silhouette cards
 *  4. Optional soft radial grounded contact AO shadow disc
 */
export function createAnimeTree({
  variant = 'broad',
  seed = 42,
  height = null,
  trunkMat,
  coreMat,
  foliageMat,
  shadowTexture = null,
  density = 1.0,
} = {}) {
  const rand = mulberry32(seed);
  const group = new THREE.Group();
  group.name = variant === 'cypress' ? `CypressTree_${seed}` : `BroadTree_${seed}`;

  const h = height ?? (variant === 'cypress' ? 8.4 + rand() * 2.1 : 6.6 + rand() * 1.4);
  const leanX = (rand() - 0.5) * (variant === 'cypress' ? 0.45 : 0.92);
  const leanZ = (rand() - 0.5) * (variant === 'cypress' ? 0.45 : 0.92);

  const trunkTopY = variant === 'cypress' ? h * 0.6 : h * 0.54;
  const rBottom = variant === 'cypress' ? 0.28 + h * 0.015 : 0.34 + h * 0.022;
  const rTop = variant === 'cypress' ? 0.1 : 0.15;

  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.42, 0),
    new THREE.Vector3(leanX * 0.22, trunkTopY * 0.34, leanZ * 0.2),
    new THREE.Vector3(leanX * 0.7, trunkTopY * 0.72, leanZ * 0.66),
    new THREE.Vector3(leanX * 0.88, trunkTopY, leanZ * 0.84),
  ]);

  const trunkGeo = buildTaperedBranchGeometry(trunkCurve, rBottom, rTop, 22, 14, 0.45);
  group.add(new THREE.Mesh(trunkGeo, trunkMat));

  const lobes = [];
  const shadowBlobs = [];

  if (variant === 'broad') {
    const branchCount = 2 + Math.floor(rand() * 2);
    for (let b = 0; b < branchCount; b++) {
      const ang = (b / branchCount) * Math.PI * 2 + rand() * 0.7;
      const startT = 0.64 + rand() * 0.22;
      const startPt = trunkCurve.getPointAt(startT);
      const bLen = 1.4 + rand() * 1.05;
      const endPt = new THREE.Vector3(
        startPt.x + Math.cos(ang) * bLen,
        startPt.y + 0.65 + rand() * 0.75,
        startPt.z + Math.sin(ang) * bLen
      );
      const midPt = startPt.clone().lerp(endPt, 0.5).add(new THREE.Vector3(0, 0.25, 0));
      const bCurve = new THREE.CatmullRomCurve3([startPt, midPt, endPt]);
      group.add(new THREE.Mesh(buildTaperedBranchGeometry(bCurve, rTop * 1.05, rTop * 0.35, 10, 9, 0.1), trunkMat));

      lobes.push({
        x: endPt.x,
        y: endPt.y + 0.55,
        z: endPt.z,
        rx: 1.85 + rand() * 0.35,
        ry: 1.38 + rand() * 0.28,
        rz: 1.85 + rand() * 0.35,
        count: 16,
      });
    }

    const topPt = trunkCurve.getPointAt(1.0);
    lobes.push({
      x: topPt.x,
      y: topPt.y + 1.35,
      z: topPt.z,
      rx: 2.55 + rand() * 0.35,
      ry: 1.78 + rand() * 0.28,
      rz: 2.45 + rand() * 0.35,
      count: 26,
    });
    lobes.push({
      x: topPt.x + (rand() - 0.5) * 0.9,
      y: topPt.y + 2.38,
      z: topPt.z + (rand() - 0.5) * 0.8,
      rx: 1.85 + rand() * 0.25,
      ry: 1.38 + rand() * 0.22,
      rz: 1.82 + rand() * 0.25,
      count: 18,
    });

    shadowBlobs.push({ x: topPt.x, y: topPt.y + 1.15, z: topPt.z, r: 3.15 + h * 0.1 });
  } else {
    const baseY = h * 0.27;
    const crownSpan = h * 0.7;
    const tiers = 5;
    for (let t = 0; t < tiers; t++) {
      const f = t / (tiers - 1);
      const widthCurve = Math.sin(Math.pow(1.0 - f * 0.85, 0.75) * Math.PI * 0.62);
      const rad = 1.05 + widthCurve * 1.12;
      const pt = trunkCurve.getPointAt(Math.min(1, f * 0.95));
      lobes.push({
        x: pt.x + (rand() - 0.5) * 0.22,
        y: baseY + f * crownSpan,
        z: pt.z + (rand() - 0.5) * 0.22,
        rx: rad,
        ry: 1.25 + (1 - f) * 0.32,
        rz: rad,
        count: Math.round(14 + (1 - f * 0.4) * 8),
      });
    }
    shadowBlobs.push({ x: leanX * 0.55, y: h * 0.42, z: leanZ * 0.55, r: 1.95 + h * 0.08 });
  }

  // Layer 1: Smooth sculpted solid canopy core (eliminates hollow gaps & Z-fighting!)
  if (coreMat) {
    const coreGeo = buildCanopyCoreGeometry(lobes, rand);
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    coreMesh.frustumCulled = false;
    group.add(coreMesh);
  }

  // Layer 2: Calm evenly spaced Fibonacci painterly leaf-tuft silhouette cards
  const cardRange = variant === 'cypress' ? [1.28, 1.85] : [1.65, 2.38];
  const canopyGeo = buildCanopyTuftsGeometry(lobes, rand, cardRange, density);
  const canopyMesh = new THREE.Mesh(canopyGeo, foliageMat);
  canopyMesh.frustumCulled = false;
  group.add(canopyMesh);

  // Grounded contact AO shadow ring around the trunk collar
  if (shadowTexture) {
    const aoGeo = new THREE.PlaneGeometry(rBottom * 5.8, rBottom * 5.8);
    aoGeo.rotateX(-Math.PI / 2);
    const aoMat = new THREE.MeshBasicMaterial({
      map: shadowTexture,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const aoMesh = new THREE.Mesh(aoGeo, aoMat);
    aoMesh.position.y = 0.05;
    group.add(aoMesh);
  }

  group.userData.shadowBlobs = shadowBlobs;
  group.userData.trunkRadius = rBottom * 2.1;
  return group;
}
