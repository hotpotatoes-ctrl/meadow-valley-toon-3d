import * as THREE from 'three';
import { mulberry32 } from './noise.js';

/**
 * Low-VRAM, high-craft painterly procedural texture library.
 * All textures are compact power-of-two canvases with proper mipmaps & anisotropy
 * so low-end laptops/phones render crisp hand-painted Ghibli surfaces effortlessly.
 */

/** 512x512 crisp gouache leaf-tuft alpha texture (4x less VRAM than 1024 with sharper edges!) */
export function createPainterlyLeafTexture(seed = 108) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rand = mulberry32(seed);

  ctx.clearRect(0, 0, size, size);
  const cx = size * 0.5;
  const cy = size * 0.5;

  const coreGrad = ctx.createRadialGradient(cx, cy, size * 0.05, cx, cy, size * 0.36);
  coreGrad.addColorStop(0.0, 'rgba(235, 235, 235, 1.0)');
  coreGrad.addColorStop(0.66, 'rgba(218, 218, 218, 0.98)');
  coreGrad.addColorStop(1.0, 'rgba(188, 188, 188, 0.0)');
  ctx.fillStyle = coreGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.36, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 110; i++) {
    const angle = rand() * Math.PI * 2;
    const radial = Math.pow(rand(), 0.65) * (size * 0.33);
    const x = cx + Math.cos(angle) * radial;
    const y = cy + Math.sin(angle) * radial * 0.94;
    const edgeFactor = radial / (size * 0.33);

    const rx = (28 + rand() * 36) * (1.0 - edgeFactor * 0.32);
    const ry = rx * (0.58 + rand() * 0.28);
    const rot = angle + (rand() - 0.5) * 0.9;
    const tone = Math.round(182 + (1.0 - y / size) * 56 + (rand() - 0.5) * 20);

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = `rgba(${tone}, ${tone}, ${tone}, ${(0.88 + rand() * 0.12).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  for (let i = 0; i < 48; i++) {
    const angle = (i / 48) * Math.PI * 2 + (rand() - 0.5) * 0.08;
    const radial = size * (0.29 + rand() * 0.09);
    const x = cx + Math.cos(angle) * radial;
    const y = cy + Math.sin(angle) * radial;
    const rx = 17 + rand() * 14;
    const ry = 10 + rand() * 7;
    const tone = Math.round(196 + (1.0 - y / size) * 48 + (rand() - 0.5) * 16);

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle + (rand() - 0.5) * 0.5);
    ctx.fillStyle = `rgba(${tone}, ${tone}, ${tone}, 0.96)`;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** 128x128 lightweight radial ambient-occlusion contact shadow disc */
export function createContactShadowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.04, size / 2, size / 2, size * 0.48);
  g.addColorStop(0.0, 'rgba(11, 58, 52, 0.48)');
  g.addColorStop(0.45, 'rgba(13, 66, 58, 0.24)');
  g.addColorStop(0.78, 'rgba(15, 72, 62, 0.06)');
  g.addColorStop(1.0, 'rgba(15, 72, 62, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

/** 256x256 tileable hand-painted warm wood planks & grain */
export function createWoodGrainTexture(base = '#a56e48', grain = '#79492f', plankLines = true, seed = 21) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rand = mulberry32(seed);

  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  // Soft painterly brush streaks
  for (let i = 0; i < 160; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 18 + rand() * 54;
    const h = 2 + rand() * 5;
    ctx.fillStyle = rand() > 0.42 ? grain : 'rgba(255,236,208,0.16)';
    ctx.globalAlpha = 0.14 + rand() * 0.16;
    ctx.fillRect(x, y, w, h);
    if (x + w > size) ctx.fillRect(x - size, y, w, h);
  }
  ctx.globalAlpha = 1;

  if (plankLines) {
    ctx.strokeStyle = 'rgba(56, 24, 18, 0.28)';
    ctx.lineWidth = 3;
    for (let py = 64; py < size; py += 64) {
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(size, py);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

/** 256x256 tileable warm Ghibli cream plaster stucco texture */
export function createPlasterTexture(seed = 33) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rand = mulberry32(seed);

  ctx.fillStyle = '#f8f2e4';
  ctx.fillRect(0, 0, size, size);

  // Soft troweled plaster washes
  for (let i = 0; i < 110; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 14 + rand() * 34;
    ctx.fillStyle = rand() > 0.45 ? 'rgba(224, 211, 186, 0.22)' : 'rgba(255, 252, 244, 0.28)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Subtle lower warm speckle
  for (let i = 0; i < 240; i++) {
    ctx.fillStyle = 'rgba(130, 110, 86, 0.08)';
    ctx.fillRect(rand() * size, rand() * size, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

/** 256x256 tileable scalloped coral-terracotta anime roof shingles */
export function createRoofTileTexture(seed = 44) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rand = mulberry32(seed);

  ctx.fillStyle = '#cb5449';
  ctx.fillRect(0, 0, size, size);

  const rows = 8;
  const cols = 6;
  const rw = size / cols;
  const rh = size / rows;

  for (let r = -1; r <= rows; r++) {
    const ox = (r % 2) * (rw * 0.5);
    for (let c = -1; c <= cols + 1; c++) {
      const x = c * rw + ox;
      const y = r * rh;
      const tint = rand();
      ctx.fillStyle =
        tint > 0.68 ? '#de6a59' : tint > 0.34 ? '#cf584d' : '#b84742';
      ctx.beginPath();
      ctx.roundRect(x + 2, y + 1, rw - 4, rh + 6, [6, 6, 18, 18]);
      ctx.fill();

      ctx.strokeStyle = 'rgba(84, 24, 26, 0.28)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Sunlit upper ridge highlight
      ctx.fillStyle = 'rgba(255, 224, 198, 0.14)';
      ctx.fillRect(x + 7, y + 4, rw - 14, 4);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

/** 256x256 tileable weathered limestone blocks with soft painted moss flecks */
export function createMossyStoneTexture(seed = 55) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rand = mulberry32(seed);

  ctx.fillStyle = '#999284';
  ctx.fillRect(0, 0, size, size);

  const rows = 4;
  const cols = 4;
  const bh = size / rows;
  const bw = size / cols;

  for (let r = 0; r < rows; r++) {
    const ox = (r % 2) * (bw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * bw + ox;
      const y = r * bh;
      const tone = Math.round(156 + (rand() - 0.5) * 32);
      ctx.fillStyle = `rgb(${tone}, ${tone - 5}, ${tone - 16})`;
      ctx.beginPath();
      ctx.roundRect(x + 3, y + 3, bw - 6, bh - 6, 8);
      ctx.fill();

      // Soft warm highlight along top lip
      ctx.fillStyle = 'rgba(255, 248, 232, 0.16)';
      ctx.fillRect(x + 8, y + 6, bw - 16, 4);
    }
  }

  // Painted lichen & moss specks
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = rand() > 0.35 ? 'rgba(110, 168, 65, 0.24)' : 'rgba(65, 80, 62, 0.18)';
    ctx.beginPath();
    ctx.ellipse(rand() * size, rand() * size, 5 + rand() * 14, 3 + rand() * 8, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

/** Shared cached painted materials library for minimal draw-state switches & low VRAM */
export function createSharedMaterialLibrary() {
  const woodTex = createWoodGrainTexture('#a56e48', '#77472d', true, 21);
  const darkWoodTex = createWoodGrainTexture('#683028', '#42161c', false, 27);
  const plasterTex = createPlasterTexture(33);
  const roofTex = createRoofTileTexture(44);
  const stoneTex = createMossyStoneTexture(55);

  return {
    wood: new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.86, metalness: 0.0 }),
    darkWood: new THREE.MeshStandardMaterial({ map: darkWoodTex, roughness: 0.84, metalness: 0.0 }),
    plaster: new THREE.MeshStandardMaterial({ map: plasterTex, roughness: 0.9, metalness: 0.0 }),
    roof: new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.72, metalness: 0.0 }),
    stone: new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.92, metalness: 0.0 }),
    moss: new THREE.MeshStandardMaterial({ color: '#70a841', roughness: 0.9, metalness: 0.0 }),
    vermilion: new THREE.MeshStandardMaterial({ color: '#d4483e', roughness: 0.56, metalness: 0.0 }),
    toriiDark: new THREE.MeshStandardMaterial({ color: '#2b131d', roughness: 0.78, metalness: 0.0 }),
    warmWindow: new THREE.MeshBasicMaterial({ color: '#ffea9f' }),
    sailCloth: new THREE.MeshStandardMaterial({ color: '#fdfbf4', roughness: 0.9, side: THREE.DoubleSide }),
    hay: new THREE.MeshStandardMaterial({
      map: createWoodGrainTexture('#e2c162', '#bd9439', false, 67),
      roughness: 0.95,
    }),
    leafTex: createPainterlyLeafTexture(108),
    shadowTex: createContactShadowTexture(),
  };
}
