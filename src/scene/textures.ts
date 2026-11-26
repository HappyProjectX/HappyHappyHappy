import * as THREE from 'three';

export interface ProceduralTextureSet {
  floorColor: THREE.CanvasTexture;
  floorNormal: THREE.CanvasTexture;
  floorRoughness: THREE.CanvasTexture;
  stoneColor: THREE.CanvasTexture;
  stoneNormal: THREE.CanvasTexture;
  stoneRoughness: THREE.CanvasTexture;
  woodColor: THREE.CanvasTexture;
  woodNormal: THREE.CanvasTexture;
  brassRoughness: THREE.CanvasTexture;
  eclipticBand: THREE.CanvasTexture;
  suedeColor: THREE.CanvasTexture;
  suedeNormal: THREE.CanvasTexture;
  suedeRoughness: THREE.CanvasTexture;
  burlapPatchColor: THREE.CanvasTexture;
  bookshelfAtlas: THREE.CanvasTexture;
  skyColor: THREE.CanvasTexture;
  auroraTexture: THREE.CanvasTexture;
  moonColor: THREE.CanvasTexture;
  parchmentColor: THREE.CanvasTexture;
  owlPlumage: THREE.CanvasTexture;
  glowHalo: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  portraitBackdropColor: THREE.CanvasTexture;
  cauldronIronRoughness: THREE.CanvasTexture;
  dispose: () => void;
}

function heightCanvasToNormalTexture(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const src = srcCtx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d')!;
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;
  const inv255Strength = strength / 255;

  const xPrev = new Int32Array(w);
  const xNext = new Int32Array(w);
  for (let x = 0; x < w; x++) {
    xPrev[x] = x === 0 ? w - 1 : x - 1;
    xNext[x] = x === w - 1 ? 0 : x + 1;
  }

  for (let y = 0; y < h; y++) {
    const yUp = (y === 0 ? h - 1 : y - 1) * w;
    const yMid = y * w;
    const yDn = (y === h - 1 ? 0 : y + 1) * w;

    for (let x = 0; x < w; x++) {
      const hl = src[(yMid + xPrev[x]) << 2];
      const hr = src[(yMid + xNext[x]) << 2];
      const hu = src[(yUp + x) << 2];
      const hd = src[(yDn + x) << 2];

      const dx = (hl - hr) * inv255Strength;
      const dy = (hu - hd) * inv255Strength;
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      const scale = 127.5 * invLen;

      const idx = (yMid + x) << 2;
      dst[idx] = (128 + dx * scale) | 0;
      dst[idx + 1] = (128 + dy * scale) | 0;
      dst[idx + 2] = (128 + scale) | 0;
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(outImg, 0, 0);

  const tex = new THREE.CanvasTexture(outCanvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createProceduralTextures(
  maxAnisotropy: number,
): ProceduralTextureSet {
  // 1. Nero Marquina Obsidian Marble Floor (512x512 Albedo + 256x256 Normal + Roughness)
  const floorSize = 512;
  const floorNormSize = 256;
  const floorCanvas = document.createElement('canvas');
  floorCanvas.width = floorSize;
  floorCanvas.height = floorSize;
  const fc = floorCanvas.getContext('2d')!;

  const floorHeightCanvas = document.createElement('canvas');
  floorHeightCanvas.width = floorNormSize;
  floorHeightCanvas.height = floorNormSize;
  const fh = floorHeightCanvas.getContext('2d')!;

  const floorRoughCanvas = document.createElement('canvas');
  floorRoughCanvas.width = floorNormSize;
  floorRoughCanvas.height = floorNormSize;
  const fr = floorRoughCanvas.getContext('2d')!;

  const baseGrad = fc.createRadialGradient(256, 256, 20, 256, 256, 360);
  baseGrad.addColorStop(0, '#0d1836');
  baseGrad.addColorStop(0.55, '#070e22');
  baseGrad.addColorStop(1, '#040814');
  fc.fillStyle = baseGrad;
  fc.fillRect(0, 0, floorSize, floorSize);

  fh.fillStyle = '#9c9c9c';
  fh.fillRect(0, 0, floorNormSize, floorNormSize);
  fr.fillStyle = '#3c3c3c';
  fr.fillRect(0, 0, floorNormSize, floorNormSize);

  const tiles = 4;
  const tileStep = floorSize / tiles;
  const normTileStep = floorNormSize / tiles;
  for (let ty = 0; ty < tiles; ty++) {
    for (let tx = 0; tx < tiles; tx++) {
      const tone = ((tx * 7 + ty * 13) % 5) * 3;
      fc.fillStyle = `rgba(${16 + tone}, ${28 + tone}, ${56 + tone * 2}, 0.25)`;
      fc.fillRect(tx * tileStep + 2, ty * tileStep + 2, tileStep - 4, tileStep - 4);

      const roughTone = 46 + ((tx * 11 + ty * 19) % 28);
      fr.fillStyle = `rgb(${roughTone}, ${roughTone}, ${roughTone})`;
      fr.fillRect(
        tx * normTileStep + 2,
        ty * normTileStep + 2,
        normTileStep - 4,
        normTileStep - 4,
      );
    }
  }

  for (let i = 0; i < 90; i++) {
    let vx = (i * 193) % floorSize;
    let vy = (i * 277) % floorSize;
    fc.strokeStyle =
      i % 4 === 0
        ? 'rgba(217, 169, 78, 0.14)'
        : i % 3 === 0
          ? 'rgba(148, 210, 255, 0.09)'
          : 'rgba(226, 232, 240, 0.06)';
    fc.lineWidth = i % 5 === 0 ? 1.4 : 0.8;
    fc.beginPath();
    fc.moveTo(vx, vy);
    for (let s = 0; s < 5; s++) {
      vx += Math.sin(i * 1.7 + s) * 26 + 14;
      vy += Math.cos(i * 1.3 + s) * 22 + 10;
      fc.lineTo(vx, vy);
    }
    fc.stroke();
  }

  fc.strokeStyle = 'rgba(212, 165, 68, 0.24)';
  fc.lineWidth = 2;
  fh.strokeStyle = '#383838';
  fh.lineWidth = 2.5;
  fr.strokeStyle = '#d4d4d4';
  fr.lineWidth = 2.5;
  for (let g = 0; g <= tiles; g++) {
    const fg = g * tileStep;
    const ng = g * normTileStep;
    fc.beginPath();
    fc.moveTo(fg, 0);
    fc.lineTo(fg, floorSize);
    fc.stroke();
    fc.beginPath();
    fc.moveTo(0, fg);
    fc.lineTo(floorSize, fg);
    fc.stroke();

    fh.beginPath();
    fh.moveTo(ng, 0);
    fh.lineTo(ng, floorNormSize);
    fh.stroke();
    fh.beginPath();
    fh.moveTo(0, ng);
    fh.lineTo(floorNormSize, ng);
    fh.stroke();

    fr.beginPath();
    fr.moveTo(ng, 0);
    fr.lineTo(ng, floorNormSize);
    fr.stroke();
    fr.beginPath();
    fr.moveTo(0, ng);
    fr.lineTo(floorNormSize, ng);
    fr.stroke();
  }

  const floorColor = new THREE.CanvasTexture(floorCanvas);
  floorColor.colorSpace = THREE.SRGBColorSpace;
  floorColor.wrapS = floorColor.wrapT = THREE.RepeatWrapping;
  floorColor.repeat.set(4, 4);
  floorColor.anisotropy = maxAnisotropy;

  const floorNormal = heightCanvasToNormalTexture(
    floorHeightCanvas,
    2.8,
    4,
    4,
    maxAnisotropy,
  );

  const floorRoughness = new THREE.CanvasTexture(floorRoughCanvas);
  floorRoughness.wrapS = floorRoughness.wrapT = THREE.RepeatWrapping;
  floorRoughness.repeat.set(4, 4);
  floorRoughness.anisotropy = maxAnisotropy;

  // 2. Chiseled Castle Ashlar Stone (256x256 Albedo + 128x128 Normal/Roughness)
  const stoneSize = 256;
  const stoneNormSize = 128;
  const stoneCanvas = document.createElement('canvas');
  stoneCanvas.width = stoneSize;
  stoneCanvas.height = stoneSize;
  const sc = stoneCanvas.getContext('2d')!;
  sc.fillStyle = '#0c1222';
  sc.fillRect(0, 0, stoneSize, stoneSize);

  const stoneHeight = document.createElement('canvas');
  stoneHeight.width = stoneNormSize;
  stoneHeight.height = stoneNormSize;
  const sh = stoneHeight.getContext('2d')!;
  sh.fillStyle = '#303030';
  sh.fillRect(0, 0, stoneNormSize, stoneNormSize);

  const stoneRough = document.createElement('canvas');
  stoneRough.width = stoneNormSize;
  stoneRough.height = stoneNormSize;
  const sr = stoneRough.getContext('2d')!;
  sr.fillStyle = '#e8e8e8';
  sr.fillRect(0, 0, stoneNormSize, stoneNormSize);

  const sRows = 8;
  const sCols = 4;
  const sTileW = stoneSize / sCols;
  const sTileH = stoneSize / sRows;
  const snTileW = stoneNormSize / sCols;
  const snTileH = stoneNormSize / sRows;
  for (let r = 0; r < sRows; r++) {
    const offset = (r % 2) * (sTileW * 0.5);
    const nOffset = offset * 0.5;
    for (let c = -1; c <= sCols; c++) {
      const x = c * sTileW + offset;
      const y = r * sTileH;
      const nx = c * snTileW + nOffset;
      const ny = r * snTileH;
      const base = 24 + ((r * 17 + c * 23) % 18);
      sc.fillStyle = `rgb(${base + 2}, ${base + 8}, ${base + 21})`;
      sc.fillRect(x + 2, y + 2, sTileW - 4, sTileH - 4);
      sc.fillStyle = 'rgba(255, 255, 255, 0.04)';
      sc.fillRect(x + 2, y + 2, sTileW - 4, 3);
      sc.fillStyle = 'rgba(0, 0, 0, 0.16)';
      sc.fillRect(x + 2, y + sTileH - 5, sTileW - 4, 3);

      const hVal = 172 + ((r * 13 + c * 11) % 52);
      sh.fillStyle = `rgb(${hVal}, ${hVal}, ${hVal})`;
      sh.fillRect(nx + 1, ny + 1, snTileW - 2, snTileH - 2);

      const rVal = 185 + ((r * 9 + c * 7) % 45);
      sr.fillStyle = `rgb(${rVal}, ${rVal}, ${rVal})`;
      sr.fillRect(nx + 1, ny + 1, snTileW - 2, snTileH - 2);
    }
  }

  const stoneColor = new THREE.CanvasTexture(stoneCanvas);
  stoneColor.colorSpace = THREE.SRGBColorSpace;
  stoneColor.wrapS = stoneColor.wrapT = THREE.RepeatWrapping;
  stoneColor.repeat.set(3, 2);
  stoneColor.anisotropy = maxAnisotropy;

  const stoneNormal = heightCanvasToNormalTexture(
    stoneHeight,
    3.0,
    3,
    2,
    maxAnisotropy,
  );

  const stoneRoughness = new THREE.CanvasTexture(stoneRough);
  stoneRoughness.wrapS = stoneRoughness.wrapT = THREE.RepeatWrapping;
  stoneRoughness.repeat.set(3, 2);
  stoneRoughness.anisotropy = maxAnisotropy;

  // 3. Oiled Antique Mahogany / Walnut Wood (256x256 Albedo + 128x128 Normal)
  const woodSize = 256;
  const woodNormSize = 128;
  const woodCanvas = document.createElement('canvas');
  woodCanvas.width = woodSize;
  woodCanvas.height = woodSize;
  const wCtx = woodCanvas.getContext('2d')!;
  wCtx.fillStyle = '#30180d';
  wCtx.fillRect(0, 0, woodSize, woodSize);

  const woodHeight = document.createElement('canvas');
  woodHeight.width = woodNormSize;
  woodHeight.height = woodNormSize;
  const whCtx = woodHeight.getContext('2d')!;
  whCtx.fillStyle = '#909090';
  whCtx.fillRect(0, 0, woodNormSize, woodNormSize);

  for (let y = 0; y < woodSize; y += 2) {
    const wave = Math.sin(y * 0.14) * 8 + Math.cos(y * 0.32) * 3;
    wCtx.strokeStyle =
      y % 8 === 0
        ? 'rgba(18, 7, 3, 0.55)'
        : y % 4 === 0
          ? 'rgba(118, 64, 34, 0.34)'
          : 'rgba(84, 43, 22, 0.25)';
    wCtx.lineWidth = 1.6;
    wCtx.beginPath();
    wCtx.moveTo(0, y);
    wCtx.bezierCurveTo(85, y + wave, 170, y - wave, woodSize, y);
    wCtx.stroke();

    if (y % 4 === 0) {
      const hy = y * 0.5;
      whCtx.strokeStyle = y % 8 === 0 ? '#555555' : '#bcbcbc';
      whCtx.lineWidth = 1.2;
      whCtx.beginPath();
      whCtx.moveTo(0, hy);
      whCtx.bezierCurveTo(42, hy + wave * 0.5, 85, hy - wave * 0.5, woodNormSize, hy);
      whCtx.stroke();
    }
  }

  const woodColor = new THREE.CanvasTexture(woodCanvas);
  woodColor.colorSpace = THREE.SRGBColorSpace;
  woodColor.wrapS = woodColor.wrapT = THREE.RepeatWrapping;
  woodColor.repeat.set(2, 2);
  woodColor.anisotropy = maxAnisotropy;

  const woodNormal = heightCanvasToNormalTexture(
    woodHeight,
    2.2,
    2,
    2,
    maxAnisotropy,
  );

  // 4. Brushed Brass + Engraved Zodiac Ecliptic Band
  const brassCanvas = document.createElement('canvas');
  brassCanvas.width = 256;
  brassCanvas.height = 256;
  const brCtx = brassCanvas.getContext('2d')!;
  brCtx.fillStyle = '#525252';
  brCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 240; i++) {
    const y = (i * 19) % 256;
    const tone = 60 + (i % 65);
    brCtx.fillStyle = `rgba(${tone}, ${tone}, ${tone}, 0.35)`;
    brCtx.fillRect(0, y, 256, 1.5);
  }
  const brassRoughness = new THREE.CanvasTexture(brassCanvas);
  brassRoughness.wrapS = brassRoughness.wrapT = THREE.RepeatWrapping;
  brassRoughness.anisotropy = maxAnisotropy;

  const eclCanvas = document.createElement('canvas');
  eclCanvas.width = 1024;
  eclCanvas.height = 128;
  const eCtx = eclCanvas.getContext('2d')!;
  const eGrad = eCtx.createLinearGradient(0, 0, 0, 128);
  eGrad.addColorStop(0, '#9d6c1e');
  eGrad.addColorStop(0.5, '#e8bc5c');
  eGrad.addColorStop(1, '#8c5f18');
  eCtx.fillStyle = eGrad;
  eCtx.fillRect(0, 0, 1024, 128);
  eCtx.strokeStyle = '#3b2406';
  for (let x = 0; x < 1024; x += 16) {
    const major = x % 64 === 0;
    eCtx.lineWidth = major ? 3 : 1.5;
    eCtx.beginPath();
    eCtx.moveTo(x, major ? 14 : 26);
    eCtx.lineTo(x, major ? 114 : 102);
    eCtx.stroke();
  }
  const eclipticBand = new THREE.CanvasTexture(eclCanvas);
  eclipticBand.colorSpace = THREE.SRGBColorSpace;
  eclipticBand.wrapS = THREE.RepeatWrapping;
  eclipticBand.anisotropy = maxAnisotropy;

  // 5. Aged Distressed Wizard Saddle-Leather & Nubuck Suede for Sorting Hat (512 Albedo + 128 Normal + 128 Roughness)
  const suedeSize = 512;
  const suedeNormSize = 128;
  const normScale = suedeNormSize / suedeSize;
  const suedeCanvas = document.createElement('canvas');
  suedeCanvas.width = suedeSize;
  suedeCanvas.height = suedeSize;
  const suCtx = suedeCanvas.getContext('2d')!;

  const suedeHeight = document.createElement('canvas');
  suedeHeight.width = suedeNormSize;
  suedeHeight.height = suedeNormSize;
  const suH = suedeHeight.getContext('2d')!;

  const suedeRoughCanvas = document.createElement('canvas');
  suedeRoughCanvas.width = suedeNormSize;
  suedeRoughCanvas.height = suedeNormSize;
  const suR = suedeRoughCanvas.getContext('2d')!;

  suCtx.fillStyle = '#6e3d26';
  suCtx.fillRect(0, 0, suedeSize, suedeSize);
  suH.fillStyle = '#848484';
  suH.fillRect(0, 0, suedeNormSize, suedeNormSize);
  suR.fillStyle = '#d2d2d2';
  suR.fillRect(0, 0, suedeNormSize, suedeNormSize);

  const makeCloudStamp = (c0: string, c1: string, c2: string) => {
    const st = document.createElement('canvas');
    st.width = 64;
    st.height = 64;
    const gctx = st.getContext('2d')!;
    const g = gctx.createRadialGradient(32, 32, 2, 32, 32, 31);
    g.addColorStop(0, c0);
    g.addColorStop(0.6, c1);
    g.addColorStop(1, c2);
    gctx.fillStyle = g;
    gctx.fillRect(0, 0, 64, 64);
    return st;
  };
  const warmCloudStamp = makeCloudStamp(
    'rgba(166, 98, 58, 0.20)',
    'rgba(140, 80, 46, 0.08)',
    'rgba(110, 61, 38, 0)',
  );
  const darkCloudStamp = makeCloudStamp(
    'rgba(48, 22, 12, 0.24)',
    'rgba(62, 30, 17, 0.10)',
    'rgba(110, 61, 38, 0)',
  );

  for (let c = 0; c < 30; c++) {
    const cx = (c * 173 + 47) % suedeSize;
    const cy = (c * 281 + 91) % suedeSize;
    const rad = 45 + (c % 5) * 24;
    const stamp = c % 2 === 0 ? warmCloudStamp : darkCloudStamp;
    const drawStamp = (ox: number, oy: number) => {
      suCtx.drawImage(stamp, cx + ox - rad, cy + oy - rad, rad * 2, rad * 2);
    };
    drawStamp(0, 0);
    if (cx < rad) drawStamp(suedeSize, 0);
    if (cx > suedeSize - rad) drawStamp(-suedeSize, 0);
    if (cy < rad) drawStamp(0, suedeSize);
    if (cy > suedeSize - rad) drawStamp(0, -suedeSize);

    suR.fillStyle =
      c % 2 === 0 ? 'rgba(142, 142, 142, 0.24)' : 'rgba(242, 242, 242, 0.22)';
    suR.fillRect(
      (cx - rad * 0.65) * normScale,
      (cy - rad * 0.65) * normScale,
      rad * 1.3 * normScale,
      rad * 1.3 * normScale,
    );
  }

  // Batched pebbled calfskin stipple (only 4 fillStyle changes total)
  suCtx.fillStyle = 'rgba(188, 122, 82, 0.13)';
  suH.fillStyle = 'rgba(182, 182, 182, 0.45)';
  for (let i = 0; i < 1800; i += 3) {
    const x = (i * 397 + ((i * 17) % 113)) % suedeSize;
    const y = (i * 613 + ((i * 31) % 89)) % suedeSize;
    const sizeP = 1.6 + (i % 3) * 0.8;
    suCtx.fillRect(x, y, sizeP, sizeP);
    suH.fillRect(x * normScale, y * normScale, 1, 1);
  }
  suCtx.fillStyle = 'rgba(44, 19, 10, 0.16)';
  suH.fillStyle = 'rgba(84, 84, 84, 0.45)';
  for (let i = 1; i < 1800; i += 3) {
    const x = (i * 397 + ((i * 17) % 113)) % suedeSize;
    const y = (i * 613 + ((i * 31) % 89)) % suedeSize;
    const sizeP = 1.6 + (i % 3) * 0.8;
    suCtx.fillRect(x, y, sizeP, sizeP);
    suH.fillRect(x * normScale, y * normScale, 1, 1);
  }

  for (let f = 0; f < 44; f++) {
    let fx = (f * 149 + 23) % suedeSize;
    let fy = (f * 227 + 61) % suedeSize;
    let angle = (f * 1.93) % (Math.PI * 2);
    const steps = 5 + (f % 4);
    const major = f % 4 === 0;

    suCtx.strokeStyle = major
      ? 'rgba(38, 15, 8, 0.34)'
      : 'rgba(54, 24, 13, 0.20)';
    suCtx.lineWidth = major ? 2.0 : 1.0;
    suCtx.lineCap = 'round';

    suH.strokeStyle = major ? '#343434' : '#585858';
    suH.lineWidth = major ? 1.4 : 0.8;
    suH.lineCap = 'round';

    suCtx.beginPath();
    suCtx.moveTo(fx, fy);
    suH.beginPath();
    suH.moveTo(fx * normScale, fy * normScale);

    for (let s = 0; s < steps; s++) {
      angle += Math.sin(f * 2.1 + s * 1.7) * 0.52;
      const segLen = 10 + ((f + s * 7) % 14);
      fx += Math.cos(angle) * segLen;
      fy += Math.sin(angle) * segLen * 0.72;
      suCtx.lineTo(fx, fy);
      suH.lineTo(fx * normScale, fy * normScale);
    }
    suCtx.stroke();
    suH.stroke();

    if (major) {
      suCtx.strokeStyle = 'rgba(186, 118, 76, 0.16)';
      suCtx.lineWidth = 1.4;
      suCtx.stroke();
    }
  }

  const suedeColor = new THREE.CanvasTexture(suedeCanvas);
  suedeColor.colorSpace = THREE.SRGBColorSpace;
  suedeColor.wrapS = suedeColor.wrapT = THREE.RepeatWrapping;
  suedeColor.repeat.set(2, 2);
  suedeColor.anisotropy = maxAnisotropy;

  const suedeNormal = heightCanvasToNormalTexture(
    suedeHeight,
    3.2,
    2,
    2,
    maxAnisotropy,
  );

  const suedeRoughness = new THREE.CanvasTexture(suedeRoughCanvas);
  suedeRoughness.wrapS = suedeRoughness.wrapT = THREE.RepeatWrapping;
  suedeRoughness.repeat.set(2, 2);
  suedeRoughness.anisotropy = maxAnisotropy;

  // Coarse Hand-Woven Homespun Burlap Patch Texture (256x256 with aged border & weave)
  const patchSize = 256;
  const patchCanvas = document.createElement('canvas');
  patchCanvas.width = patchSize;
  patchCanvas.height = patchSize;
  const paCtx = patchCanvas.getContext('2d')!;
  paCtx.fillStyle = '#58311f';
  paCtx.fillRect(0, 0, patchSize, patchSize);

  // Alternating warp & weft homespun yarn strands
  for (let p = 0; p < patchSize; p += 6) {
    const toneA = 96 + ((p * 7) % 28);
    const toneB = 72 + ((p * 11) % 24);
    paCtx.fillStyle = `rgba(${toneA}, ${Math.round(toneA * 0.58)}, ${Math.round(toneA * 0.38)}, 0.62)`;
    paCtx.fillRect(p, 0, 3, patchSize);
    paCtx.fillStyle = `rgba(${toneB}, ${Math.round(toneB * 0.54)}, ${Math.round(toneB * 0.34)}, 0.58)`;
    paCtx.fillRect(0, p, patchSize, 3);

    // Dark crevices between yarn threads
    paCtx.fillStyle = 'rgba(26, 10, 5, 0.52)';
    paCtx.fillRect(p + 3, 0, 1.5, patchSize);
    paCtx.fillRect(0, p + 3, patchSize, 1.5);
  }
  // Frayed darkened vignette around patch edges
  const paVig = paCtx.createRadialGradient(128, 128, 68, 128, 128, 175);
  paVig.addColorStop(0, 'rgba(180, 118, 76, 0.14)');
  paVig.addColorStop(0.75, 'rgba(40, 18, 10, 0.18)');
  paVig.addColorStop(1, 'rgba(22, 9, 4, 0.68)');
  paCtx.fillStyle = paVig;
  paCtx.fillRect(0, 0, patchSize, patchSize);

  const burlapPatchColor = new THREE.CanvasTexture(patchCanvas);
  burlapPatchColor.colorSpace = THREE.SRGBColorSpace;
  burlapPatchColor.anisotropy = maxAnisotropy;

  // 6. Antique Library Bookshelf Spine Atlas (512x512)
  const bookCanvas = document.createElement('canvas');
  bookCanvas.width = 512;
  bookCanvas.height = 512;
  const bCtx = bookCanvas.getContext('2d')!;
  bCtx.fillStyle = '#0c0a09';
  bCtx.fillRect(0, 0, 512, 512);

  const tomePalette = [
    '#28303d',
    '#3d1d1f',
    '#1b3329',
    '#272438',
    '#4c341f',
    '#1e293b',
    '#38251a',
  ];
  const shelfRows = 4;
  const rowH = 512 / shelfRows;
  for (let r = 0; r < shelfRows; r++) {
    let bx = 6;
    let idx = 0;
    while (bx < 498) {
      const bw = 20 + ((r * 13 + idx * 17) % 18);
      const bh = rowH - 18 - ((idx * 7 + r * 5) % 16);
      const by = r * rowH + (rowH - bh - 6);
      const color = tomePalette[(idx + r * 3) % tomePalette.length];

      bCtx.fillStyle = color;
      bCtx.fillRect(bx, by, bw, bh);
      bCtx.fillStyle = 'rgba(9, 9, 11, 0.55)';
      bCtx.fillRect(bx, by, 3, bh);
      bCtx.fillRect(bx + bw - 3, by, 3, bh);

      // Gold-leaf embossed spine bands
      bCtx.fillStyle =
        idx % 3 === 0 ? 'rgba(217, 169, 78, 0.72)' : 'rgba(148, 163, 184, 0.35)';
      bCtx.fillRect(bx + 3, by + 12, bw - 6, 3);
      bCtx.fillRect(bx + 3, by + 20, bw - 6, 2);
      bCtx.fillRect(bx + 3, by + bh - 18, bw - 6, 3);

      bx += bw + 2;
      idx++;
    }
    // Shelf oak lip
    bCtx.fillStyle = '#29150b';
    bCtx.fillRect(0, (r + 1) * rowH - 6, 512, 6);
  }
  const bookshelfAtlas = new THREE.CanvasTexture(bookCanvas);
  bookshelfAtlas.colorSpace = THREE.SRGBColorSpace;
  bookshelfAtlas.anisotropy = maxAnisotropy;

  // 7. Midnight Cosmos Sky Vault & Cratered Full Moon
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 512;
  skyCanvas.height = 256;
  const kCtx = skyCanvas.getContext('2d')!;
  const skyGrad = kCtx.createLinearGradient(0, 0, 0, 256);
  skyGrad.addColorStop(0, '#01030a');
  skyGrad.addColorStop(0.42, '#050f29');
  skyGrad.addColorStop(0.76, '#0b1b42');
  skyGrad.addColorStop(1, '#07112b');
  kCtx.fillStyle = skyGrad;
  kCtx.fillRect(0, 0, 512, 256);

  for (let i = 0; i < 14; i++) {
    const nx = ((i * 181) % 460) + 25;
    const ny = ((i * 89) % 180) + 25;
    const nr = 52 + (i % 4) * 22;
    const neb = kCtx.createRadialGradient(nx, ny, 2, nx, ny, nr);
    neb.addColorStop(
      0,
      i % 3 === 0
        ? 'rgba(34, 211, 238, 0.2)'
        : i % 2 === 0
          ? 'rgba(52, 211, 153, 0.15)'
          : 'rgba(129, 140, 248, 0.16)',
    );
    neb.addColorStop(1, 'rgba(3, 8, 23, 0)');
    kCtx.fillStyle = neb;
    kCtx.fillRect(nx - nr, ny - nr, nr * 2, nr * 2);
  }

  for (let i = 0; i < 420; i++) {
    const sx = (i * 293 + 31) % 512;
    const sy = (i * 199 + 17) % 248;
    const sr = i % 31 === 0 ? 2.2 : i % 7 === 0 ? 1.4 : 1.0;
    kCtx.fillStyle =
      i % 13 === 0
        ? 'rgba(253, 230, 138, 0.96)'
        : i % 5 === 0
          ? 'rgba(165, 243, 252, 0.92)'
          : 'rgba(255, 255, 255, 0.8)';
    kCtx.fillRect(sx, sy, sr, sr);
  }
  const skyColor = new THREE.CanvasTexture(skyCanvas);
  skyColor.colorSpace = THREE.SRGBColorSpace;
  skyColor.wrapS = THREE.RepeatWrapping;
  skyColor.wrapT = THREE.ClampToEdgeWrapping;

  const moonCanvas = document.createElement('canvas');
  moonCanvas.width = 256;
  moonCanvas.height = 256;
  const mCtx = moonCanvas.getContext('2d')!;
  const mGrad = mCtx.createRadialGradient(110, 110, 15, 128, 128, 128);
  mGrad.addColorStop(0, '#f8fafc');
  mGrad.addColorStop(0.65, '#cbd5e1');
  mGrad.addColorStop(1, '#94a3b8');
  mCtx.fillStyle = mGrad;
  mCtx.fillRect(0, 0, 256, 256);
  for (let c = 0; c < 28; c++) {
    const cx = 30 + ((c * 137) % 195);
    const cy = 30 + ((c * 199) % 195);
    const cr = 5 + (c % 5) * 4.5;
    mCtx.fillStyle =
      c % 2 === 0 ? 'rgba(71, 85, 105, 0.22)' : 'rgba(100, 116, 139, 0.16)';
    mCtx.beginPath();
    mCtx.arc(cx, cy, cr, 0, Math.PI * 2);
    mCtx.fill();
  }
  const moonColor = new THREE.CanvasTexture(moonCanvas);
  moonColor.colorSpace = THREE.SRGBColorSpace;

  // 8. Flowing Northern Lights Aurora Curtain Texture (single shared gradient stamp)
  const aurCanvas = document.createElement('canvas');
  aurCanvas.width = 256;
  aurCanvas.height = 128;
  const aCtx = aurCanvas.getContext('2d')!;
  const colGrad = aCtx.createLinearGradient(0, 0, 0, 128);
  colGrad.addColorStop(0, 'rgba(129, 140, 248, 0)');
  colGrad.addColorStop(0.28, 'rgba(129, 140, 248, 0.16)');
  colGrad.addColorStop(0.56, 'rgba(34, 211, 238, 0.44)');
  colGrad.addColorStop(0.84, 'rgba(52, 211, 153, 0.48)');
  colGrad.addColorStop(1, 'rgba(52, 211, 153, 0)');
  aCtx.fillStyle = colGrad;
  for (let x = 0; x < 256; x += 4) {
    const wave =
      0.45 + 0.55 * Math.sin(x * 0.064) * Math.cos(x * 0.034 + 0.8);
    aCtx.globalAlpha = Math.max(0.05, wave);
    aCtx.fillRect(x, 0, 4, 128);
  }
  aCtx.globalAlpha = 1;
  const auroraTexture = new THREE.CanvasTexture(aurCanvas);
  auroraTexture.colorSpace = THREE.SRGBColorSpace;
  auroraTexture.wrapS = THREE.RepeatWrapping;
  auroraTexture.wrapT = THREE.ClampToEdgeWrapping;

  // 9. Parchment Star Map + Hedwig Feather Speckle Plumage
  const parchCanvas = document.createElement('canvas');
  parchCanvas.width = 512;
  parchCanvas.height = 512;
  const pCtx = parchCanvas.getContext('2d')!;
  const pGrad = pCtx.createRadialGradient(256, 256, 30, 256, 256, 360);
  pGrad.addColorStop(0, '#f3e3bf');
  pGrad.addColorStop(0.7, '#d6b780');
  pGrad.addColorStop(1, '#a98146');
  pCtx.fillStyle = pGrad;
  pCtx.fillRect(0, 0, 512, 512);
  pCtx.strokeStyle = 'rgba(120, 74, 20, 0.55)';
  pCtx.lineWidth = 4;
  pCtx.beginPath();
  pCtx.arc(256, 256, 175, 0, Math.PI * 2);
  pCtx.stroke();
  pCtx.beginPath();
  pCtx.arc(256, 256, 120, 0, Math.PI * 2);
  pCtx.stroke();
  pCtx.strokeRect(18, 18, 476, 476);
  const parchmentColor = new THREE.CanvasTexture(parchCanvas);
  parchmentColor.colorSpace = THREE.SRGBColorSpace;
  parchmentColor.anisotropy = maxAnisotropy;

  const owlCanvas = document.createElement('canvas');
  owlCanvas.width = 256;
  owlCanvas.height = 256;
  const oCtx = owlCanvas.getContext('2d')!;
  oCtx.fillStyle = '#f8fafc';
  oCtx.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 14; r++) {
    for (let c = 0; c < 10; c++) {
      if ((r + c) % 2 === 0) {
        oCtx.fillStyle = 'rgba(71, 85, 105, 0.28)';
        oCtx.beginPath();
        oCtx.ellipse(
          c * 26 + ((r % 2) * 13),
          r * 19 + 8,
          6,
          2.2,
          0,
          0,
          Math.PI * 2,
        );
        oCtx.fill();
      }
    }
  }
  const owlPlumage = new THREE.CanvasTexture(owlCanvas);
  owlPlumage.colorSpace = THREE.SRGBColorSpace;
  owlPlumage.anisotropy = maxAnisotropy;

  // 10. Astral Glow Halo & Contact Shadow
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = 128;
  glowCanvas.height = 128;
  const glCtx = glowCanvas.getContext('2d')!;
  const glGrad = glCtx.createRadialGradient(64, 64, 2, 64, 64, 62);
  glGrad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  glGrad.addColorStop(0.24, 'rgba(186, 230, 253, 0.78)');
  glGrad.addColorStop(0.55, 'rgba(56, 189, 248, 0.24)');
  glGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  glCtx.fillStyle = glGrad;
  glCtx.fillRect(0, 0, 128, 128);
  const glowHalo = new THREE.CanvasTexture(glowCanvas);
  glowHalo.colorSpace = THREE.SRGBColorSpace;

  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const shCtx = shadowCanvas.getContext('2d')!;
  const shGrad = shCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  shGrad.addColorStop(0, 'rgba(0, 0, 0, 0.88)');
  shGrad.addColorStop(0.55, 'rgba(0, 0, 0, 0.36)');
  shGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shadowCanvas);

  // 11. Baroque Portrait Oil Canvas & Craquelure Backdrop (512x512)
  const portCanvas = document.createElement('canvas');
  portCanvas.width = 512;
  portCanvas.height = 512;
  const ptCtx = portCanvas.getContext('2d')!;
  const ptGrad = ptCtx.createRadialGradient(256, 210, 24, 256, 256, 360);
  ptGrad.addColorStop(0, '#5b232b');
  ptGrad.addColorStop(0.45, '#331622');
  ptGrad.addColorStop(0.82, '#171022');
  ptGrad.addColorStop(1, '#090710');
  ptCtx.fillStyle = ptGrad;
  ptCtx.fillRect(0, 0, 512, 512);

  // Subtle damask & curtain drapery folds on painted canvas
  for (let d = 0; d < 16; d++) {
    const dx = d * 34;
    const fGrad = ptCtx.createLinearGradient(dx, 0, dx + 34, 0);
    fGrad.addColorStop(0, 'rgba(0, 0, 0, 0.22)');
    fGrad.addColorStop(0.5, 'rgba(230, 184, 92, 0.06)');
    fGrad.addColorStop(1, 'rgba(0, 0, 0, 0.2)');
    ptCtx.fillStyle = fGrad;
    ptCtx.fillRect(dx, 0, 34, 512);
  }
  // Faint golden astrological sigil behind portrait wizard
  ptCtx.strokeStyle = 'rgba(230, 184, 92, 0.2)';
  ptCtx.lineWidth = 2;
  ptCtx.beginPath();
  ptCtx.arc(256, 210, 138, 0, Math.PI * 2);
  ptCtx.stroke();
  ptCtx.beginPath();
  ptCtx.arc(256, 210, 152, 0, Math.PI * 2);
  ptCtx.stroke();
  // Antique oil varnish craquelure
  ptCtx.strokeStyle = 'rgba(12, 8, 6, 0.24)';
  ptCtx.lineWidth = 1;
  for (let cr = 0; cr < 56; cr++) {
    let cx = (cr * 131) % 512;
    let cy = (cr * 197) % 512;
    ptCtx.beginPath();
    ptCtx.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += Math.sin(cr * 1.9 + s) * 24;
      cy += Math.cos(cr * 2.3 + s) * 24;
      ptCtx.lineTo(cx, cy);
    }
    ptCtx.stroke();
  }
  const portraitBackdropColor = new THREE.CanvasTexture(portCanvas);
  portraitBackdropColor.colorSpace = THREE.SRGBColorSpace;
  portraitBackdropColor.anisotropy = maxAnisotropy;

  // 12. Hammered Cast-Iron Cauldron Roughness Map (128x128)
  const ironCanvas = document.createElement('canvas');
  ironCanvas.width = 128;
  ironCanvas.height = 128;
  const irCtx = ironCanvas.getContext('2d')!;
  irCtx.fillStyle = '#8e8e8e';
  irCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 180; i++) {
    const x = (i * 53) % 128;
    const y = (i * 89) % 128;
    const r = 3 + (i % 5);
    const tone = i % 2 === 0 ? 115 + (i % 50) : 165 + (i % 55);
    irCtx.fillStyle = `rgba(${tone}, ${tone}, ${tone}, 0.38)`;
    irCtx.fillRect(x, y, r, r);
  }
  const cauldronIronRoughness = new THREE.CanvasTexture(ironCanvas);
  cauldronIronRoughness.wrapS = cauldronIronRoughness.wrapT = THREE.RepeatWrapping;
  cauldronIronRoughness.repeat.set(3, 2);
  cauldronIronRoughness.anisotropy = maxAnisotropy;

  return {
    floorColor,
    floorNormal,
    floorRoughness,
    stoneColor,
    stoneNormal,
    stoneRoughness,
    woodColor,
    woodNormal,
    brassRoughness,
    eclipticBand,
    suedeColor,
    suedeNormal,
    suedeRoughness,
    burlapPatchColor,
    bookshelfAtlas,
    skyColor,
    auroraTexture,
    moonColor,
    parchmentColor,
    owlPlumage,
    glowHalo,
    contactShadow,
    portraitBackdropColor,
    cauldronIronRoughness,
    dispose: () => {
      floorColor.dispose();
      floorNormal.dispose();
      floorRoughness.dispose();
      stoneColor.dispose();
      stoneNormal.dispose();
      stoneRoughness.dispose();
      woodColor.dispose();
      woodNormal.dispose();
      brassRoughness.dispose();
      eclipticBand.dispose();
      suedeColor.dispose();
      suedeNormal.dispose();
      suedeRoughness.dispose();
      burlapPatchColor.dispose();
      bookshelfAtlas.dispose();
      skyColor.dispose();
      auroraTexture.dispose();
      moonColor.dispose();
      parchmentColor.dispose();
      owlPlumage.dispose();
      glowHalo.dispose();
      contactShadow.dispose();
      portraitBackdropColor.dispose();
      cauldronIronRoughness.dispose();
    },
  };
}
