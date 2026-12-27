import * as THREE from 'three';
import { mulberry32 } from '../core/noise.js';
import { getTerrainHeight, streamCenterX, streamHalfWidth, WATER_LEVEL } from '../core/terrainField.js';

/**
 * Diverse textured anime-toon landmarks & low-draw-call instanced props.
 * All materials are pulled from the shared cached `matLib` (minimal VRAM & GPU state switches!).
 */

function addGroundAO(group, rx, rz, shadowTex, y = 0.04, opacity = 0.6) {
  if (!shadowTex) return;
  const geo = new THREE.PlaneGeometry(rx, rz);
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  m.position.y = y;
  group.add(m);
}

/** 1. Hilltop Windmill with painted plaster, terracotta roof tiles & spinning sails */
export function createWindmill(matLib) {
  const group = new THREE.Group();
  group.name = 'HilltopWindmill';

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.4, 1.0, 20), matLib.stone);
  plinth.position.y = 0.45;
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 2.08, 5.8, 20), matLib.plaster);
  tower.position.y = 3.45;
  const eaves = new THREE.Mesh(new THREE.TorusGeometry(1.56, 0.14, 10, 24), matLib.darkWood);
  eaves.rotation.x = Math.PI / 2;
  eaves.position.y = 6.26;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.88, 2.25, 20), matLib.roof);
  roof.position.y = 7.3;
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.38, 0.14), matLib.darkWood);
  door.position.set(0, 1.08, 2.02);
  const win = new THREE.Mesh(new THREE.CircleGeometry(0.38, 16), matLib.warmWindow);
  win.position.set(0, 3.85, 1.62);

  group.add(plinth, tower, eaves, roof, door, win);

  const rotor = new THREE.Group();
  rotor.position.set(0, 5.3, 1.82);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.56, 14), matLib.darkWood);
  hub.rotation.x = Math.PI / 2;
  rotor.add(hub);

  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = (i / 4) * Math.PI * 2;
    const spar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 4.6, 0.12), matLib.darkWood);
    spar.position.y = 2.3;
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.04, 3.45), matLib.sailCloth);
    cloth.position.set(0.55, 2.65, 0.05);
    arm.add(spar, cloth);
    rotor.add(arm);
  }
  group.add(rotor);

  addGroundAO(group, 6.8, 6.8, matLib.shadowTex, 0.05, 0.65);
  group.userData.rotor = rotor;
  return group;
}

/** 2. Cozy Ghibli Cottage with painted plaster, scalloped roof shingles, stone chimney & windows */
export function createMeadowCottage(matLib) {
  const group = new THREE.Group();
  group.name = 'MeadowCottage';

  const body = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.65, 3.4), matLib.plaster);
  body.position.y = 1.3;
  group.add(body);

  const rShape = new THREE.Shape();
  rShape.moveTo(-2.65, 0);
  rShape.lineTo(0, 1.9);
  rShape.lineTo(2.65, 0);
  rShape.closePath();
  const rGeo = new THREE.ExtrudeGeometry(rShape, {
    depth: 4.1,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.08,
    bevelSegments: 2,
  });
  rGeo.translate(0, 0, -2.05);
  const roof = new THREE.Mesh(rGeo, matLib.roof);
  roof.position.y = 2.52;
  roof.scale.set(0.96, 1.0, 1.0);
  group.add(roof);

  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.66, 1.65, 0.66), matLib.stone);
  chimney.position.set(1.38, 3.78, -0.58);
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.88, 1.52, 0.14), matLib.darkWood);
  door.position.set(-0.68, 0.78, 1.72);
  const stoop = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.18, 0.8), matLib.stone);
  stoop.position.set(-0.68, 0.09, 2.02);
  group.add(chimney, door, stoop);

  [
    [1.0, 1.48, 1.72, 0],
    [-2.22, 1.48, 0, Math.PI / 2],
    [2.22, 1.48, 0, Math.PI / 2],
  ].forEach(([wx, wy, wz, ry]) => {
    const wg = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.94, 0.1), matLib.darkWood);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.72), matLib.warmWindow);
    glass.position.z = 0.06;
    wg.add(frame, glass);
    wg.position.set(wx, wy, wz);
    wg.rotation.y = ry;
    group.add(wg);
  });

  addGroundAO(group, 6.8, 5.6, matLib.shadowTex, 0.04, 0.62);
  return group;
}

/** 3. Cozy Stone Well & Stacked Golden Hay Bales (Windmill Ridge props) */
export function createStoneWellAndHay(matLib) {
  const group = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.96, 0.82, 14), matLib.stone);
  base.position.y = 0.41;
  const pL = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.65, 6), matLib.darkWood);
  pL.position.set(-0.74, 1.48, 0);
  const pR = pL.clone();
  pR.position.x = 0.74;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(1.38, 0.82, 4), matLib.roof);
  cap.position.y = 2.48;
  cap.rotation.y = Math.PI / 4;
  group.add(base, pL, pR, cap);

  // Stacked hay bales beside the well
  [
    [2.3, 0.36, 0.2, 0.3],
    [3.15, 0.36, -0.15, -0.2],
    [2.68, 0.98, 0.05, 0.12],
  ].forEach(([hx, hy, hz, ry]) => {
    const bale = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.76, 12), matLib.hay);
    bale.rotation.z = Math.PI / 2;
    bale.rotation.y = ry;
    bale.position.set(hx, hy, hz);
    group.add(bale);
  });
  addGroundAO(group, 4.5, 2.5, matLib.shadowTex, 0.04, 0.5);
  return group;
}

/** 4. Smooth Vermilion Torii Gate & Mossy Shrine Altar */
export function createToriiGate(matLib, scale = 1.0) {
  const group = new THREE.Group();
  group.name = 'ToriiGate';

  [-1.72, 1.72].forEach((px) => {
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.4, 0.54, 14), matLib.stone);
    plinth.position.set(px, 0.26, 0);
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.27, 4.3, 16), matLib.vermilion);
    pillar.position.set(px, 2.45, 0);
    group.add(plinth, pillar);
  });

  const nuki = new THREE.Mesh(new THREE.BoxGeometry(4.85, 0.28, 0.24), matLib.vermilion);
  nuki.position.set(0, 3.78, 0);
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-2.85, 4.82, 0),
    new THREE.Vector3(-1.35, 4.56, 0),
    new THREE.Vector3(0, 4.52, 0),
    new THREE.Vector3(1.35, 4.56, 0),
    new THREE.Vector3(2.85, 4.82, 0),
  ]);
  const cap = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.2, 10, false), matLib.toriiDark);
  cap.scale.set(1, 0.78, 1.55);
  const sub = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.16, 8, false), matLib.vermilion);
  sub.position.y = -0.22;
  sub.scale.set(0.96, 0.76, 1.25);
  const tablet = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.82, 0.16), matLib.toriiDark);
  tablet.position.set(0, 4.14, 0);

  group.add(nuki, cap, sub, tablet);
  addGroundAO(group, 5.8, 2.4, matLib.shadowTex, 0.04, 0.58);
  group.scale.setScalar(scale);
  return group;
}

export function createShrineAltar(matLib) {
  const group = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.52, 1.8), matLib.stone);
  base.position.y = 0.26;
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.4, 1.25), matLib.wood);
  body.position.y = 1.22;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.75, 1.0, 4), matLib.roof);
  roof.position.y = 2.4;
  roof.rotation.y = Math.PI / 4;
  const moss = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8), matLib.moss);
  moss.scale.set(1.4, 0.35, 0.9);
  moss.position.set(-0.6, 0.55, 0.65);
  group.add(base, body, roof, moss);
  addGroundAO(group, 3.6, 2.8, matLib.shadowTex, 0.04, 0.55);
  return group;
}

/** 5. Ancient Mossy Stone Ruin Archways */
export function createRuinArch(matLib, scale = 1.0) {
  const group = new THREE.Group();
  [-2.05, 2.05].forEach((px, i) => {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 3.7, 14), matLib.stone);
    col.position.set(px, 1.85, 0);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.34, 1.18), matLib.stone);
    cap.position.set(px, 3.72, 0);
    const moss = new THREE.Mesh(new THREE.SphereGeometry(0.48, 10, 8), matLib.moss);
    moss.scale.set(1.2, 0.36, 1.1);
    moss.position.set(px + (i === 0 ? 0.1 : -0.1), 3.92, 0.08);
    group.add(col, cap, moss);
  });
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(5.3, 0.58, 0.98), matLib.stone);
  lintel.position.set(0, 4.14, 0);
  const topMoss = new THREE.Mesh(new THREE.SphereGeometry(0.98, 10, 8), matLib.moss);
  topMoss.scale.set(1.8, 0.25, 0.52);
  topMoss.position.set(-0.6, 4.44, 0);
  group.add(lintel, topMoss);
  addGroundAO(group, 5.8, 2.4, matLib.shadowTex, 0.04, 0.56);
  group.scale.setScalar(scale);
  return group;
}

/** 6. Single Stone Lantern (reuses cached matLib) */
export function createStoneLantern(matLib) {
  const group = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.24, 6), matLib.stone);
  base.position.y = 0.12;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.72, 10), matLib.stone);
  shaft.position.y = 0.58;
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.24, 0.16, 6), matLib.stone);
  deck.position.y = 0.98;
  const core = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.28), matLib.warmWindow);
  core.position.y = 1.22;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.48, 0.32, 6), matLib.stone);
  cap.position.y = 1.54;
  const moss = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.16, 6), matLib.moss);
  moss.position.set(0.06, 1.62, 0.04);
  group.add(base, shaft, deck, core, cap, moss);
  addGroundAO(group, 1.3, 1.3, matLib.shadowTex, 0.03, 0.5);
  return group;
}

/** 7. Wooden Arched Footbridge & Lakeside Pier Dock */
export function createStreamBridge(matLib, zPos = -6.8) {
  const group = new THREE.Group();
  const cx = streamCenterX(zPos);
  const hw = streamHalfWidth(zPos);
  const span = hw * 2.28;
  const width = 1.95;

  const archCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-span * 0.5, 0.34, 0),
    new THREE.Vector3(-span * 0.22, 0.92, 0),
    new THREE.Vector3(0, 1.12, 0),
    new THREE.Vector3(span * 0.22, 0.92, 0),
    new THREE.Vector3(span * 0.5, 0.34, 0),
  ]);

  // Batch all deck planks into 1 single InstancedMesh draw call!
  const plankCount = 18;
  const plankInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.4, 0.1, width), matLib.wood, plankCount);
  const dummy = new THREE.Object3D();
  const tan = new THREE.Vector3();
  for (let i = 0; i < plankCount; i++) {
    const t = i / (plankCount - 1);
    archCurve.getPointAt(t, dummy.position);
    archCurve.getTangentAt(t, tan);
    dummy.rotation.set(0, 0, Math.atan2(tan.y, tan.x));
    dummy.updateMatrix();
    plankInst.setMatrixAt(i, dummy.matrix);
  }
  group.add(plankInst);

  [-width * 0.48, width * 0.48].forEach((sideZ) => {
    const railPts = archCurve.getPoints(10).map((p) => new THREE.Vector3(p.x, p.y + 0.72, sideZ));
    group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(railPts), 20, 0.055, 8, false), matLib.darkWood));
    for (let k = 0; k <= 4; k++) {
      const p = archCurve.getPointAt(k / 4);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.82, 8), matLib.darkWood);
      post.position.set(p.x, p.y + 0.38, sideZ);
      group.add(post);
    }
  });

  group.position.set(cx, WATER_LEVEL + 0.06, zPos);
  group.rotation.y = 0.08;
  return group;
}

export function createFishingDock(matLib) {
  const group = new THREE.Group();
  const plankInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.38, 0.1, 2.2), matLib.wood, 12);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 12; i++) {
    dummy.position.set(i * 0.44, 0.38, 0);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    plankInst.setMatrixAt(i, dummy.matrix);
  }
  group.add(plankInst);

  for (let i = 0; i < 3; i++) {
    const x = i * 2.1 + 0.35;
    [-0.96, 0.96].forEach((z) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.4, 8), matLib.darkWood);
      post.position.set(x, 0.18, z);
      group.add(post);
    });
  }
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.48, 0.56), matLib.wood);
  crate.position.set(4.1, 0.66, -0.58);
  crate.rotation.y = 0.3;
  group.add(crate);

  group.position.set(1.3, WATER_LEVEL + 0.02, 5.4);
  group.rotation.y = -0.14;
  return group;
}

export function createSignpost(matLib) {
  const group = new THREE.Group();
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 2.15, 8), matLib.darkWood);
  post.position.y = 1.05;
  group.add(post);
  [
    { y: 1.72, ry: 0.25 },
    { y: 1.38, ry: -2.4 },
    { y: 1.06, ry: -0.9 },
  ].forEach(({ y, ry }) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.24, 0.06), matLib.plaster);
    b.position.set(Math.cos(ry) * 0.36, y, -Math.sin(ry) * 0.36);
    b.rotation.y = ry;
    group.add(b);
  });
  addGroundAO(group, 1.1, 1.1, matLib.shadowTex, 0.03, 0.48);
  return group;
}

export function createMeadowBench(matLib) {
  const group = new THREE.Group();
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.12, 0.58), matLib.wood);
  seat.position.y = 0.52;
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.44, 0.1), matLib.wood);
  back.position.set(0, 0.88, -0.24);
  back.rotation.x = -0.14;
  group.add(seat, back);
  [-0.76, 0.76].forEach((lx) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.52, 0.5), matLib.darkWood);
    leg.position.set(lx, 0.26, 0);
    group.add(leg);
  });
  addGroundAO(group, 2.3, 1.2, matLib.shadowTex, 0.03, 0.5);
  return group;
}

export function createFenceRun(matLib, points) {
  const group = new THREE.Group();
  for (let i = 0; i < points.length; i++) {
    const [x, z] = points[i];
    const y = getTerrainHeight(x, z);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 0.92, 6), matLib.darkWood);
    post.position.set(x, y + 0.42, z);
    group.add(post);

    if (i < points.length - 1) {
      const [nx, nz] = points[i + 1];
      const ny = getTerrainHeight(nx, nz);
      const a = new THREE.Vector3(x, y, z);
      const b = new THREE.Vector3(nx, ny, nz);
      const len = a.distanceTo(b);
      [0.34, 0.68].forEach((h) => {
        const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, len, 6), matLib.wood);
        rail.position.copy(a).lerp(b, 0.5);
        rail.position.y += h;
        rail.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
        group.add(rail);
      });
    }
  }
  return group;
}

export function createPennantBanner(matLib, color = '#ef5a67') {
  const group = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 4.4, 8), matLib.darkWood);
  pole.position.y = 2.2;
  group.add(pole);

  const s = new THREE.Shape();
  s.moveTo(0, 0.36);
  s.lineTo(1.72, 0.0);
  s.lineTo(0, -0.36);
  s.closePath();
  const flag = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
  flag.position.set(0.05, 3.82, 0);
  group.add(flag);
  group.userData.flag = flag;
  return group;
}

/** Instanced batch for ALL lily pads, lotus blooms & bank reeds (3 draw calls total!) */
export function createLilyPadsAndReeds(seed = 246) {
  const rand = mulberry32(seed);
  const group = new THREE.Group();

  const padSpots = [
    [4.4, 2.2], [5.1, 1.5], [4.8, 3.8], [6.2, 8.2], [7.2, 9.0],
    [5.8, -1.8], [6.6, -2.6], [8.2, -9.5], [4.2, 6.8], [11.2, 4.6],
    [10.4, 3.6], [6.8, 0.4], [9.4, -12.8], [4.8, -14.2], [7.6, -20.5],
  ];

  const padInst = new THREE.InstancedMesh(
    new THREE.CircleGeometry(0.32, 12, 0.25, Math.PI * 1.85),
    new THREE.MeshBasicMaterial({ color: '#4cb848', side: THREE.DoubleSide }),
    padSpots.length
  );
  const bloomSpots = padSpots.filter((_, i) => i % 3 === 0);
  const bloomInst = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(0.11, 0),
    new THREE.MeshBasicMaterial({ color: '#ff8fb8' }),
    bloomSpots.length
  );

  const dummy = new THREE.Object3D();
  padSpots.forEach(([px, pz], i) => {
    const s = 0.78 + rand() * 0.55;
    dummy.position.set(px, WATER_LEVEL + 0.035, pz);
    dummy.rotation.set(-Math.PI / 2, 0, rand() * Math.PI * 2);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    padInst.setMatrixAt(i, dummy.matrix);
  });
  bloomSpots.forEach(([px, pz], i) => {
    dummy.position.set(px, WATER_LEVEL + 0.09, pz);
    dummy.rotation.set(0, rand() * 3, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    bloomInst.setMatrixAt(i, dummy.matrix);
  });

  const reedClusters = [
    [2.6, 3.6], [3.0, 7.6], [10.6, 7.4], [11.8, 0.6], [3.6, -2.8],
    [11.4, -3.6], [3.8, -9.2], [9.6, 10.2], [7.2, 4.2], [8.8, -18.2],
  ];
  const reedInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.015, 0.032, 1.25, 5),
    new THREE.MeshBasicMaterial({ color: '#2b7d4b' }),
    reedClusters.length * 5
  );
  let ri = 0;
  reedClusters.forEach(([cx, cz]) => {
    for (let k = 0; k < 5; k++) {
      const h = 0.75 + rand() * 0.55;
      dummy.position.set(cx + (rand() - 0.5) * 0.8, WATER_LEVEL + h * 0.5, cz + (rand() - 0.5) * 0.8);
      dummy.rotation.set(0, 0, (rand() - 0.5) * 0.2);
      dummy.scale.set(1, h, 1);
      dummy.updateMatrix();
      reedInst.setMatrixAt(ri++, dummy.matrix);
    }
  });

  group.add(padInst, bloomInst, reedInst);
  return group;
}

export function createArenaPlaza(matLib) {
  const group = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(8.2, 8.6, 0.18, 42), matLib.stone);
  disc.position.y = 0.03;
  const ring = new THREE.Mesh(new THREE.RingGeometry(4.9, 5.45, 42), matLib.moss);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.13;
  group.add(disc, ring);
  return group;
}
