import * as THREE from 'three';
import { mulberry32 } from '../core/noise.js';
import { buildCanopyCoreGeometry, buildCanopyTuftsGeometry } from './foliage.js';

/**
 * Cozy rounded painterly anime bush with smooth solid volumetric core
 * plus evenly spaced outer leaf-tuft silhouette cards (zero overlapping card flicker).
 */
export function createAnimeBush({
  radius = 0.95,
  seed = 7,
  coreMat = null,
  foliageMat,
  shadowTexture = null,
  density = 1.0,
} = {}) {
  const rand = mulberry32(seed);
  const group = new THREE.Group();
  group.name = `AnimeBush_${seed}`;

  const lobes = [
    {
      x: 0,
      y: radius * 0.56,
      z: 0,
      rx: radius * 1.12,
      ry: radius * 0.72,
      rz: radius * 1.02,
      count: 14,
    },
    {
      x: radius * (0.48 + rand() * 0.2) * (rand() > 0.5 ? 1 : -1),
      y: radius * 0.44,
      z: radius * (rand() - 0.5) * 0.35,
      rx: radius * 0.78,
      ry: radius * 0.56,
      rz: radius * 0.78,
      count: 10,
    },
    {
      x: radius * (rand() - 0.5) * 0.32,
      y: radius * 0.86,
      z: radius * (rand() - 0.5) * 0.28,
      rx: radius * 0.72,
      ry: radius * 0.52,
      rz: radius * 0.68,
      count: 10,
    },
  ];

  if (coreMat) {
    const coreMesh = new THREE.Mesh(buildCanopyCoreGeometry(lobes, rand), coreMat);
    coreMesh.frustumCulled = false;
    group.add(coreMesh);
  }

  const tuftsMesh = new THREE.Mesh(
    buildCanopyTuftsGeometry(lobes, rand, [radius * 0.78, radius * 1.16], density),
    foliageMat
  );
  tuftsMesh.frustumCulled = false;
  group.add(tuftsMesh);

  if (shadowTexture) {
    const aoGeo = new THREE.PlaneGeometry(radius * 2.8, radius * 2.6);
    aoGeo.rotateX(-Math.PI / 2);
    const aoMat = new THREE.MeshBasicMaterial({
      map: shadowTexture,
      transparent: true,
      depthWrite: false,
      opacity: 0.62,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const aoMesh = new THREE.Mesh(aoGeo, aoMat);
    aoMesh.position.y = 0.06;
    group.add(aoMesh);
  }

  group.userData.shadowBlobs = [{ x: 0, y: radius * 0.5, z: 0, r: radius * 1.15 }];
  return group;
}
