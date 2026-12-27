import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

import { ZONES } from '../data/zones.js';
import { createSharedUniforms, applyPaletteToUniforms } from '../core/shadowSetup.js';
import { createSharedMaterialLibrary } from '../core/textures.js';
import { getTerrainHeight, isDryLand, WATER_LEVEL, streamCenterX } from '../core/terrainField.js';

import { createAnimeSky } from '../assets/sky.js';
import { createAnimeTerrain, createShadowBlobUniform, MAX_SHADOW_BLOBS } from '../assets/terrain.js';
import { createCausticWater } from '../assets/water.js';
import { createAnimeWaterfall } from '../assets/waterfall.js';
import {
  createAnimeTree,
  createTrunkMaterial,
  createCanopyCoreMaterial,
  createFoliageMaterial,
} from '../assets/foliage.js';
import { createAnimeBush } from '../assets/bushes.js';
import { createMossyRock } from '../assets/rocks.js';
import { createGrassAndFlowers } from '../assets/grassAndFlowers.js';
import { createFloatingParticles } from '../assets/particles.js';
import { createHorizonVista } from '../assets/horizon.js';
import {
  createWindmill,
  createMeadowCottage,
  createStoneWellAndHay,
  createToriiGate,
  createShrineAltar,
  createStoneLantern,
  createRuinArch,
  createStreamBridge,
  createFishingDock,
  createSignpost,
  createMeadowBench,
  createFenceRun,
  createPennantBanner,
  createLilyPadsAndReeds,
  createArenaPlaza,
} from '../assets/landmarks.js';

const QUALITY_TIERS = {
  lite: { maxDpr: 1.0, grassRatio: 0.42 },
  balanced: { maxDpr: 1.5, grassRatio: 0.78 },
  crisp: { maxDpr: 2.0, grassRatio: 1.0 },
};

/** Detect modest hardware automatically so low-end devices start silky smooth */
function detectDefaultQuality() {
  const cores = navigator.hardwareConcurrency || 4;
  const mem = navigator.deviceMemory || 4;
  if (cores <= 4 || mem <= 4) return 'lite';
  if ((window.devicePixelRatio || 1) >= 2 && cores >= 8) return 'crisp';
  return 'balanced';
}

function createSteppingStoneFord(matLib) {
  const group = new THREE.Group();
  const zLine = 11.4;
  const cx = streamCenterX(zLine);
  const inst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 0.58, 0.34, 12), matLib.stone, 7);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 7; i++) {
    const off = i - 3;
    dummy.position.set(cx + off * 1.25, WATER_LEVEL - 0.02, zLine + Math.sin(off * 0.8) * 0.28);
    dummy.scale.set(1.15, 1, 0.92);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  }
  group.add(inst);
  return group;
}

export function createMeadowWorld(canvas, { onZoneChange, onQualityChange } = {}) {
  const initialQuality = detectDefaultQuality();
  const qCfg = QUALITY_TIERS[initialQuality];

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, qCfg.maxDpr));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#bfd9ec', 48, 172);

  const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.35, 390);
  camera.position.set(...ZONES[0].camPos);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.055;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.minPolarAngle = 0.12;
  controls.minDistance = 3.5;
  controls.maxDistance = 76.0;
  controls.target.set(...ZONES[0].target);
  controls.update();

  const hemiLight = new THREE.HemisphereLight('#a8d5f2', '#1a685b', 1.22);
  const sunLight = new THREE.DirectionalLight('#fffbe3', 1.62);
  sunLight.position.set(24, 28, 18);
  scene.add(hemiLight, sunLight);

  const sharedUniforms = createSharedUniforms('ghibli');
  const shadowBlobUniforms = createShadowBlobUniform();
  const matLib = createSharedMaterialLibrary();

  const trunkMat = createTrunkMaterial(sharedUniforms, { isLab: false });
  const coreMat = createCanopyCoreMaterial(sharedUniforms, { isLab: false });
  const foliageMat = createFoliageMaterial(sharedUniforms, matLib.leafTex, { isLab: false });

  // ── Sky Dome & Distant Horizon Vista ──
  scene.add(createAnimeSky({ sharedUniforms, radius: 320 }));

  const horizonVista = createHorizonVista({ sharedUniforms });
  scene.add(horizonVista.group);

  // ── Core 192x192 Valley Terrain, River & Animated Waterfall ──
  const terrain = createAnimeTerrain({
    sharedUniforms,
    shadowBlobUniforms,
    size: 192,
    segments: 156,
  });
  scene.add(terrain);

  const river = createCausticWater({
    sharedUniforms,
    width: 118,
    length: 118,
    segments: 108,
  });
  scene.add(river);

  const waterfall = createAnimeWaterfall({ sharedUniforms, position: [12.0, 0, -30.5] });
  scene.add(waterfall.group);

  const shadowBlobs = [];
  const exclusions = [];
  const registerBlobs = (obj, wx, wy, wz) => {
    const blobs = obj.userData.shadowBlobs;
    if (!blobs) return;
    for (const b of blobs) {
      if (shadowBlobs.length < MAX_SHADOW_BLOBS) {
        shadowBlobs.push(new THREE.Vector4(wx + b.x, wy + b.y, wz + b.z, b.r));
      }
    }
  };

  // Curated broad grove across all 5 scenic zones (lightweight density on distant trees!)
  const treeSpecs = [
    // Zone 1: Clearing framing broadleafs (ref 1)
    { variant: 'broad', x: -9.4, z: 5.2, h: 7.8, seed: 12, hero: true },
    { variant: 'broad', x: -13.6, z: 0.4, h: 8.6, seed: 25, hero: true },
    { variant: 'broad', x: -11.2, z: 12.6, h: 7.9, seed: 29, hero: true },
    // Zone 2: Lagoon, waterfall bluff & bridge banks
    { variant: 'broad', x: 16.5, z: 2.8, h: 8.2, seed: 63, hero: true },
    { variant: 'broad', x: 18.2, z: 11.4, h: 7.6, seed: 71, hero: false },
    { variant: 'cypress', x: 15.0, z: -6.4, h: 9.2, seed: 82, hero: true },
    { variant: 'broad', x: 5.4, z: -32.2, h: 8.4, seed: 88, hero: false },
    { variant: 'cypress', x: 19.6, z: -32.0, h: 9.6, seed: 92, hero: false },
    // Zone 3: Windmill Ridge framing pines & broadleafs
    { variant: 'broad', x: -34.5, z: -14.5, h: 8.8, seed: 101, hero: false },
    { variant: 'cypress', x: -33.0, z: -24.5, h: 10.2, seed: 107, hero: false },
    { variant: 'broad', x: -20.5, z: -27.5, h: 8.2, seed: 112, hero: false },
    { variant: 'cypress', x: -36.8, z: -20.0, h: 9.6, seed: 116, hero: false },
    // Zone 4: Cypress Shrine Grove (ref 3 tall poplar cluster)
    { variant: 'cypress', x: -8.2, z: -16.8, h: 9.6, seed: 31, hero: true },
    { variant: 'cypress', x: -5.4, z: -21.0, h: 10.0, seed: 44, hero: true },
    { variant: 'cypress', x: -17.8, z: -22.2, h: 9.5, seed: 57, hero: true },
    { variant: 'cypress', x: -13.6, z: -31.8, h: 10.5, seed: 128, hero: false },
    { variant: 'cypress', x: -9.8, z: -31.2, h: 9.8, seed: 133, hero: false },
    { variant: 'broad', x: -6.2, z: -29.8, h: 8.4, seed: 139, hero: false },
    { variant: 'broad', x: -1.8, z: -22.5, h: 8.2, seed: 144, hero: true },
    // Zone 5: Sky Arena framing perimeter
    { variant: 'cypress', x: 22.8, z: -26.5, h: 9.8, seed: 151, hero: false },
    { variant: 'broad', x: 42.2, z: -25.2, h: 9.0, seed: 156, hero: false },
    { variant: 'broad', x: 44.5, z: -11.5, h: 8.5, seed: 162, hero: false },
    { variant: 'cypress', x: 34.8, z: -30.0, h: 10.2, seed: 168, hero: false },
    { variant: 'broad', x: 26.8, z: -1.8, h: 8.0, seed: 174, hero: false },
    // Outer valley framing trees for seamless panoramic vistas
    { variant: 'broad', x: 2.2, z: -26.5, h: 8.8, seed: 181, hero: false },
    { variant: 'broad', x: -24.0, z: 5.5, h: 8.6, seed: 194, hero: false },
    { variant: 'broad', x: 24.5, z: 21.0, h: 8.4, seed: 202, hero: false },
    { variant: 'cypress', x: -3.2, z: 22.0, h: 9.6, seed: 209, hero: false },
    { variant: 'broad', x: -22.8, z: -5.4, h: 8.2, seed: 215, hero: false },
    { variant: 'cypress', x: 29.5, z: 8.5, h: 9.4, seed: 222, hero: false },
  ];

  for (const spec of treeSpecs) {
    const y = getTerrainHeight(spec.x, spec.z);
    const tree = createAnimeTree({
      variant: spec.variant,
      seed: spec.seed,
      height: spec.h,
      trunkMat,
      coreMat,
      foliageMat,
      shadowTexture: matLib.shadowTex,
      density: spec.hero ? 0.85 : 0.56,
    });
    tree.position.set(spec.x, y, spec.z);
    scene.add(tree);
    if (spec.hero) registerBlobs(tree, spec.x, y, spec.z);
    exclusions.push({ x: spec.x, z: spec.z, r: tree.userData.trunkRadius || 0.95 });
  }

  // ── Landmarks across all 5 scenic zones ──
  const signpost = createSignpost(matLib);
  signpost.position.set(0.9, getTerrainHeight(0.9, -0.4), -0.4);
  scene.add(signpost);
  exclusions.push({ x: 0.9, z: -0.4, r: 0.8 });

  const bench = createMeadowBench(matLib);
  bench.position.set(-4.5, getTerrainHeight(-4.5, 3.4), 3.4);
  bench.rotation.y = 0.82;
  scene.add(bench);
  exclusions.push({ x: -4.5, z: 3.4, r: 1.5 });

  scene.add(createStreamBridge(matLib, -6.8));
  scene.add(createFishingDock(matLib));
  scene.add(createSteppingStoneFord(matLib));
  scene.add(createLilyPadsAndReeds(246));

  // Bushes on both pond islets
  const islandBush1 = createAnimeBush({ radius: 0.95, seed: 10, coreMat, foliageMat, density: 0.72 });
  islandBush1.position.set(9.2, getTerrainHeight(9.2, 6.2) - 0.1, 6.2);
  scene.add(islandBush1);

  const islandBush2 = createAnimeBush({ radius: 0.76, seed: 18, coreMat, foliageMat, density: 0.7 });
  islandBush2.position.set(6.8, getTerrainHeight(6.8, -15.8) - 0.1, -15.8);
  scene.add(islandBush2);

  // Zone 3: Windmill Ridge (-28, -20)
  const windmill = createWindmill(matLib);
  windmill.position.set(-28.4, getTerrainHeight(-28.4, -20.8) - 0.08, -20.8);
  windmill.rotation.y = 0.54;
  scene.add(windmill);
  exclusions.push({ x: -28.4, z: -20.8, r: 3.8 });

  const cottage = createMeadowCottage(matLib);
  cottage.position.set(-20.4, getTerrainHeight(-20.4, -18.2) - 0.08, -18.2);
  cottage.rotation.y = 0.42;
  scene.add(cottage);
  exclusions.push({ x: -20.4, z: -18.2, r: 3.8 });

  const wellAndHay = createStoneWellAndHay(matLib);
  wellAndHay.position.set(-24.8, getTerrainHeight(-24.8, -14.2) - 0.04, -14.2);
  wellAndHay.rotation.y = -0.3;
  scene.add(wellAndHay);
  exclusions.push({ x: -24.8, z: -14.2, r: 2.2 });

  scene.add(
    createFenceRun(matLib, [[-23.5, -10.8], [-20.5, -10.2], [-17.5, -10.0], [-14.5, -10.4], [-11.6, -11.4]]),
    createFenceRun(matLib, [[-7.2, 9.6], [-4.4, 10.2], [-1.6, 10.6]])
  );

  // Zone 4: Cypress Shrine Hollow
  const torii = createToriiGate(matLib, 1.12);
  torii.position.set(-12.2, getTerrainHeight(-12.2, -24.8) - 0.04, -24.8);
  torii.rotation.y = 0.25;
  scene.add(torii);
  exclusions.push({ x: -12.2, z: -24.8, r: 2.2 });

  const altar = createShrineAltar(matLib);
  altar.position.set(-13.2, getTerrainHeight(-13.2, -29.2) - 0.04, -29.2);
  altar.rotation.y = 0.25;
  scene.add(altar);
  exclusions.push({ x: -13.2, z: -29.2, r: 2.2 });

  [
    [-9.5, -21.8], [-14.6, -20.8], [-10.0, -27.8], [-15.2, -27.0], [-22.4, -13.8], [-25.0, -17.6],
  ].forEach(([lx, lz]) => {
    const l = createStoneLantern(matLib);
    l.position.set(lx, getTerrainHeight(lx, lz) - 0.02, lz);
    scene.add(l);
    exclusions.push({ x: lx, z: lz, r: 0.75 });
  });

  // Zone 5: Sky Arena Plateau
  const arX = 32.0;
  const arZ = -15.5;
  const plaza = createArenaPlaza(matLib);
  plaza.position.set(arX, getTerrainHeight(arX, arZ) - 0.05, arZ);
  scene.add(plaza);
  exclusions.push({ x: arX, z: arZ, r: 8.6 });

  [0.2, 1.85, 3.45, 5.05].forEach((a) => {
    const arch = createRuinArch(matLib, 1.08);
    const ax = arX + Math.cos(a) * 9.8;
    const az = arZ + Math.sin(a) * 9.8;
    arch.position.set(ax, getTerrainHeight(ax, az) - 0.06, az);
    arch.lookAt(arX, arch.position.y, arZ);
    scene.add(arch);
  });

  const bannerColors = ['#ef5a67', '#f5963e', '#f6df53', '#6ea4f7', '#ad6ff6', '#f06ab9'];
  const banners = bannerColors.map((col, i) => {
    const ang = (i / bannerColors.length) * Math.PI * 2 + 0.45;
    const bx = arX + Math.cos(ang) * 11.4;
    const bz = arZ + Math.sin(ang) * 11.4;
    const b = createPennantBanner(matLib, col);
    b.position.set(bx, getTerrainHeight(bx, bz) - 0.05, bz);
    b.rotation.y = 0.2;
    scene.add(b);
    return b;
  });

  // Soft painterly bushes across the valley
  [
    { x: -7.0, z: 3.4, r: 0.88, seed: 14 },
    { x: -3.4, z: -5.8, r: 0.8, seed: 22 },
    { x: 1.8, z: -8.2, r: 0.84, seed: 28 },
    { x: 13.8, z: -1.8, r: 0.98, seed: 35 },
    { x: 14.5, z: 7.4, r: 0.88, seed: 41 },
    { x: -11.8, z: -4.0, r: 0.98, seed: 49 },
    { x: -30.5, z: -16.8, r: 0.94, seed: 55 },
    { x: -21.8, z: -26.5, r: 0.92, seed: 62 },
    { x: 24.5, z: -22.2, r: 0.9, seed: 68 },
    { x: 39.8, z: -8.2, r: 0.96, seed: 74 },
  ].forEach((b) => {
    const y = getTerrainHeight(b.x, b.z) - 0.08;
    const bush = createAnimeBush({ radius: b.r, seed: b.seed, coreMat, foliageMat, shadowTexture: matLib.shadowTex, density: 0.72 });
    bush.position.set(b.x, y, b.z);
    scene.add(bush);
    registerBlobs(bush, b.x, y, b.z);
    exclusions.push({ x: b.x, z: b.z, r: b.r * 0.75 });
  });

  shadowBlobUniforms.uShadowBlobCount.value = shadowBlobs.length;
  for (let i = 0; i < shadowBlobs.length; i++) {
    shadowBlobUniforms.uShadowBlobs.value[i].copy(shadowBlobs[i]);
  }

  // Smooth rounded mossy boulders framing banks, trails & waterfall bluff
  [
    { x: 1.5, z: 8.0, r: 0.98, squashY: 0.72, stretchX: 1.24, seed: 5, yaw: 0.4 },
    { x: 2.3, z: 1.2, r: 0.74, squashY: 0.66, stretchX: 1.18, seed: 9, yaw: 1.2 },
    { x: 12.6, z: 3.4, r: 0.9, squashY: 0.76, stretchX: 1.14, seed: 13, yaw: -0.6 },
    { x: -2.4, z: -4.0, r: 0.68, squashY: 0.68, stretchX: 1.24, seed: 17, yaw: 2.1 },
    { x: -5.6, z: 0.8, r: 0.58, squashY: 0.65, stretchX: 1.15, seed: 23, yaw: 0.9 },
    { x: 12.8, z: -8.6, r: 0.86, squashY: 0.7, stretchX: 1.2, seed: 29, yaw: -1.1 },
    { x: 7.4, z: -28.8, r: 1.85, squashY: 0.92, stretchX: 1.22, seed: 33, yaw: 0.2 }, // Waterfall left bluff rock
    { x: 16.5, z: -29.2, r: 1.95, squashY: 0.95, stretchX: 1.18, seed: 39, yaw: -0.5 }, // Waterfall right bluff rock
    { x: -14.8, z: -14.0, r: 0.88, squashY: 0.74, stretchX: 1.16, seed: 37, yaw: 0.3 },
    { x: -24.5, z: -23.5, r: 0.96, squashY: 0.7, stretchX: 1.26, seed: 43, yaw: 1.7 },
    { x: 21.8, z: -13.5, r: 0.98, squashY: 0.72, stretchX: 1.22, seed: 51, yaw: 2.5 },
    { x: 40.5, z: -18.5, r: 0.92, squashY: 0.72, stretchX: 1.18, seed: 59, yaw: 0.2 },
  ].forEach((rs) => {
    const dry = isDryLand(rs.x, rs.z, 0.12);
    const rock = createMossyRock({
      radius: rs.r,
      squashY: rs.squashY,
      stretchX: rs.stretchX,
      seed: rs.seed,
      sharedUniforms,
      shadowTexture: dry ? matLib.shadowTex : null,
    });
    const y = dry ? getTerrainHeight(rs.x, rs.z) + rs.r * 0.12 : WATER_LEVEL + rs.r * 0.08;
    rock.position.set(rs.x, y, rs.z);
    rock.rotation.y = rs.yaw;
    scene.add(rock);
    exclusions.push({ x: rs.x, z: rs.z, r: rs.r * rs.stretchX * 0.86 });
  });

  // Low-end-optimized instanced grass & wildflowers scaled by quality tier
  const grassAndFlowers = createGrassAndFlowers({
    sharedUniforms,
    shadowBlobUniforms,
    bladeCount: 15500,
    flowerCount: 1850,
    spreadRadius: 48,
    exclusions,
    seed: 777,
  });
  grassAndFlowers.userData.setQualityRatio(qCfg.grassRatio);
  scene.add(grassAndFlowers);

  const particles = createFloatingParticles({ sharedUniforms, count: 140, seed: 314 });
  scene.add(particles);

  // ── Navigation State (Linear 5-Zone Camera OR Free Orbit) ──
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2(-99, -99);
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.5);
  const pointerHit = new THREE.Vector3(999, 0, 999);
  const pointerHitTarget = new THREE.Vector3(999, 0, 999);
  const tmpMid = new THREE.Vector3();
  const tmpDir = new THREE.Vector3();
  let pointerActiveTarget = 0;

  let currentMode = 'zones'; // 'zones' | 'free'
  let currentZoneIdx = 0;
  let camAnim = null;
  let lastWheelStep = 0;

  const setCameraGoal = (posArr, targetArr, duration = 1.05) => {
    const endPos = new THREE.Vector3(...posArr);
    const endTarget = new THREE.Vector3(...targetArr);
    const midPos = camera.position.clone().lerp(endPos, 0.5);
    midPos.y = Math.max(midPos.y, Math.max(camera.position.y, endPos.y) + 2.6);
    camAnim = {
      startPos: camera.position.clone(),
      midPos,
      startTarget: controls.target.clone(),
      endPos,
      endTarget,
      t: 0,
      duration,
    };
  };

  controls.addEventListener('start', () => {
    camAnim = null;
  });

  const goToZone = (idx) => {
    const wrapped = (idx + ZONES.length) % ZONES.length;
    currentZoneIdx = wrapped;
    const z = ZONES[wrapped];
    setCameraGoal(z.camPos, z.target, 1.05);
    onZoneChange?.(wrapped, z);
  };

  const nextZone = () => goToZone(currentZoneIdx + 1);
  const prevZone = () => goToZone(currentZoneIdx - 1);

  const setMode = (mode) => {
    currentMode = mode;
    controls.enableZoom = mode === 'free';
    if (mode === 'zones') goToZone(currentZoneIdx);
  };

  const setQuality = (tierKey) => {
    const cfg = QUALITY_TIERS[tierKey] || QUALITY_TIERS.balanced;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cfg.maxDpr));
    renderer.setSize(window.innerWidth, window.innerHeight);
    grassAndFlowers.userData.setQualityRatio(cfg.grassRatio);
    onQualityChange?.(tierKey);
  };

  canvas.addEventListener('pointermove', (e) => {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    if (raycaster.ray.intersectPlane(groundPlane, pointerHit)) {
      pointerHitTarget.copy(pointerHit);
      pointerActiveTarget = 1.0;
    }
  });

  canvas.addEventListener('pointerleave', () => {
    pointerActiveTarget = 0;
  });

  canvas.addEventListener(
    'wheel',
    (e) => {
      if (currentMode !== 'zones') return;
      if (Math.abs(e.deltaY) < 18) return;
      e.preventDefault();
      e.stopPropagation();
      const now = performance.now();
      if (now - lastWheelStep < 540) return;
      lastWheelStep = now;
      if (e.deltaY > 0) nextZone();
      else prevZone();
    },
    { passive: false, capture: true }
  );

  const setSunElevation = (deg) => {
    const rad = THREE.MathUtils.degToRad(deg);
    const az = 0.62;
    tmpDir.set(Math.cos(rad) * Math.sin(az), Math.sin(rad), Math.cos(rad) * Math.cos(az)).normalize();
    sharedUniforms.uSunDir.value.copy(tmpDir);
    sunLight.position.copy(tmpDir).multiplyScalar(36);
  };
  setSunElevation(34);

  const setPalette = (key) => {
    applyPaletteToUniforms(sharedUniforms, key, scene, { sun: sunLight, hemi: hemiLight });
  };

  controls.enableZoom = false;
  onZoneChange?.(0, ZONES[0]);
  onQualityChange?.(initialQuality);

  const onResize = () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  };
  window.addEventListener('resize', onResize);

  const clock = new THREE.Clock();
  let rafId = 0;

  const animate = () => {
    rafId = requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.elapsedTime;

    sharedUniforms.uTime.value = elapsed;

    // Smooth windmill sails, waterfall mist, fluttering pennants, & gliding birds
    const spinSpeed = 0.42 + sharedUniforms.uWindStrength.value * 0.48;
    if (windmill.userData.rotor) windmill.userData.rotor.rotation.z = -elapsed * spinSpeed;
    waterfall.update(elapsed);
    horizonVista.update(elapsed);

    for (let i = 0; i < banners.length; i++) {
      banners[i].userData.flag.rotation.y =
        Math.sin(elapsed * 2.4 + i * 0.9) * (0.16 + sharedUniforms.uWindStrength.value * 0.14);
    }

    // Damped cursor grass parting (zero GC churn)
    sharedUniforms.uPointerActive.value = THREE.MathUtils.damp(sharedUniforms.uPointerActive.value, pointerActiveTarget, 5.5, dt);
    sharedUniforms.uPointerWorld.value.x = THREE.MathUtils.damp(sharedUniforms.uPointerWorld.value.x, pointerHitTarget.x, 9.0, dt);
    sharedUniforms.uPointerWorld.value.z = THREE.MathUtils.damp(sharedUniforms.uPointerWorld.value.z, pointerHitTarget.z, 9.0, dt);

    if (camAnim) {
      camAnim.t += dt / camAnim.duration;
      const p = Math.min(camAnim.t, 1);
      const e = 1 - Math.pow(1 - p, 4);
      const inv = 1 - e;
      tmpMid.copy(camAnim.midPos);
      camera.position
        .set(0, 0, 0)
        .addScaledVector(camAnim.startPos, inv * inv)
        .addScaledVector(tmpMid, 2 * inv * e)
        .addScaledVector(camAnim.endPos, e * e);
      controls.target.lerpVectors(camAnim.startTarget, camAnim.endTarget, e);
      if (camAnim.t >= 1) camAnim = null;
    }

    controls.update();
    renderer.render(scene, camera);
  };
  animate();

  return {
    sharedUniforms,
    setMode,
    goToZone,
    nextZone,
    prevZone,
    setPalette,
    setSunElevation,
    setQuality,
    getTerrainHeight,
    dispose: () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      renderer.dispose();
    },
  };
}
