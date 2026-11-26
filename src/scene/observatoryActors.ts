import * as THREE from 'three';

export interface ArmillaryPortalRig {
  root: THREE.Group;
  outerRing: THREE.Mesh;
  middleRing: THREE.Mesh;
  innerRing: THREE.Mesh;
  coreCrystal: THREE.Mesh;
  auraSprite: THREE.Sprite;
  setActivationLevel: (level: number) => void;
}

export interface SortingHatRig {
  root: THREE.Group;
  hatPivot: THREE.Group;
  tipPivot: THREE.Group;
  browGroup: THREE.Group;
  jawGroup: THREE.Group;
  hitbox: THREE.Mesh;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function gaussian2D(
  x: number,
  y: number,
  cx: number,
  cy: number,
  sx: number,
  sy: number,
  angle = 0,
): number {
  const dx = x - cx;
  const dy = y - cy;
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  const rx = dx * ca + dy * sa;
  const ry = -dx * sa + dy * ca;
  const q = (rx * rx) / (sx * sx) + (ry * ry) / (sy * sy);
  return q > 12 ? 0 : Math.exp(-q);
}

/**
 * Builds an organic variable-radius sculpted leather fold / cord along a 3D curve
 * using parallel-transport frames (zero Frenet flip) and per-vertex AO/ridge colors.
 */
function buildSculptedFoldGeometry(
  points: THREE.Vector3[],
  tubularSegments: number,
  radialSegments: number,
  radiusProfile: (
    t: number,
    alpha: number,
  ) => { rx: number; ry: number; shade?: number },
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal', 0.5);
  const centers: THREE.Vector3[] = [];
  const tangents: THREE.Vector3[] = [];
  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    centers.push(curve.getPointAt(t));
    tangents.push(curve.getTangentAt(t).normalize());
  }

  // Parallel-transport frame (N, B, T right-handed: N x B = T)
  const normals: THREE.Vector3[] = [];
  const binormals: THREE.Vector3[] = [];
  const t0 = tangents[0];
  const refUp =
    Math.abs(t0.y) < 0.9
      ? new THREE.Vector3(0, 1, 0)
      : new THREE.Vector3(0, 0, 1);
  const n0 = new THREE.Vector3().crossVectors(refUp, t0).normalize();
  const b0 = new THREE.Vector3().crossVectors(t0, n0).normalize();
  normals.push(n0);
  binormals.push(b0);

  for (let i = 1; i <= tubularSegments; i++) {
    const ti = tangents[i];
    const prevN = normals[i - 1];
    const dot = prevN.x * ti.x + prevN.y * ti.y + prevN.z * ti.z;
    const ni = new THREE.Vector3(
      prevN.x - ti.x * dot,
      prevN.y - ti.y * dot,
      prevN.z - ti.z * dot,
    ).normalize();
    const bi = new THREE.Vector3().crossVectors(ti, ni).normalize();
    normals.push(ni);
    binormals.push(bi);
  }

  const ringStride = radialSegments + 1;
  const vertCount = (tubularSegments + 1) * ringStride;
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const colors = new Float32Array(vertCount * 3);

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    // Taper ends smoothly so every leather fold tucks organically into surrounding skin
    const endTaper =
      0.14 + 0.86 * smoothstep(0, 0.11, t) * smoothstep(1, 0.89, t);
    const c = centers[i];
    const n = normals[i];
    const b = binormals[i];

    for (let j = 0; j <= radialSegments; j++) {
      const v = j / radialSegments;
      const alpha = v * Math.PI * 2;
      const prof = radiusProfile(t, alpha);
      const rx = prof.rx * endTaper;
      const ry = prof.ry * endTaper;

      const ca = Math.cos(alpha);
      const sa = Math.sin(alpha);
      const vx = c.x + n.x * (rx * ca) + b.x * (ry * sa);
      const vy = c.y + n.y * (rx * ca) + b.y * (ry * sa);
      const vz = c.z + n.z * (rx * ca) + b.z * (ry * sa);

      const idx = i * ringStride + j;
      positions[idx * 3] = vx;
      positions[idx * 3 + 1] = vy;
      positions[idx * 3 + 2] = vz;

      uvs[idx * 2] = t * 1.8;
      uvs[idx * 2 + 1] = v;

      // Burnished outer crest highlight vs darkened underside crease AO
      const crest = 0.5 + 0.5 * Math.sin(alpha + 0.45);
      const baseShade =
        (prof.shade ?? 1.0) * (0.48 + 0.62 * crest) * (0.72 + 0.28 * endTaper);
      colors[idx * 3] = Math.min(1.22, baseShade * 1.08);
      colors[idx * 3 + 1] = Math.min(1.12, baseShade * 0.94);
      colors[idx * 3 + 2] = Math.min(1.04, baseShade * 0.84);
    }
  }

  const indices: number[] = [];
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * ringStride + j;
      const bIdx = (i + 1) * ringStride + j;
      const cIdx = i * ringStride + (j + 1);
      const dIdx = (i + 1) * ringStride + (j + 1);
      // Outward winding: (C - A) x (B - A) = (dP/dAlpha) x (dP/dt) = +Normal
      indices.push(a, cIdx, dIdx, a, dIdx, bIdx);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a cinematic, deeply sculpted 3D Hogwarts Sorting Hat with:
 * - Closed thick aged saddle-leather brim with upturned wizard wings, front scar & 3D stitches
 * - Unified anthropomorphic crinkled leather face (deep eye sockets, pinched nose bridge,
 *   cheek/jowl folds, recessed dark mouth throat, and 360-degree slouching crown creases)
 * - Articulated overhanging V-scowl brow ridge (`browGroup`), crooked upper lip,
 *   and hinged speaking lower jaw with flexing chin leather apron (`jawGroup`)
 * - Gathered twisted collar band, lofted side wing-pleat flaps, and tarnished bronze buckle
 * - Spiral-creased drooping hooked wizard cone (`tipPivot`) with 3D side seam
 * - Three surface-conformed curved homespun patches with perimeter cobbler stitches
 */
export function buildSortingHatRig(
  suedeColorTex: THREE.Texture,
  suedeNormalTex: THREE.Texture,
  suedeRoughnessTex: THREE.Texture,
  patchColorTex: THREE.Texture,
  isSoftwareGl: boolean,
): SortingHatRig {
  const root = new THREE.Group();
  const hatPivot = new THREE.Group();
  root.add(hatPivot);

  // Shared physical distressed saddle-leather material with vertex-color AO & nubuck sheen
  const leatherVertexMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    vertexColors: true,
    map: suedeColorTex,
    normalMap: suedeNormalTex,
    normalScale: new THREE.Vector2(1.5, 1.5),
    roughnessMap: suedeRoughnessTex,
    roughness: 0.84,
    metalness: 0.03,
    sheen: isSoftwareGl ? 0 : 0.78,
    sheenRoughness: 0.66,
    sheenColor: new THREE.Color(0xdc9e70),
    clearcoat: isSoftwareGl ? 0 : 0.08,
    clearcoatRoughness: 0.62,
  });

  const innerCavityMat = new THREE.MeshStandardMaterial({
    color: 0x100502,
    roughness: 0.98,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const patchMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    map: patchColorTex,
    normalMap: suedeNormalTex,
    normalScale: new THREE.Vector2(1.55, 1.55),
    roughness: 0.94,
    metalness: 0.02,
  });

  const waxCordMat = new THREE.MeshStandardMaterial({
    color: 0x1c0b05,
    roughness: 0.58,
    metalness: 0.06,
  });

  const antiqueBuckleMat = new THREE.MeshStandardMaterial({
    color: 0xa87b36,
    metalness: 0.86,
    roughness: 0.32,
  });

  const setVertexLeatherShade = (
    arr: Float32Array,
    idx: number,
    shade: number,
    warmth = 0,
  ) => {
    const s = Math.max(0.14, shade);
    arr[idx * 3] = Math.min(1.26, s * (1.02 + warmth * 0.16));
    arr[idx * 3 + 1] = Math.min(1.14, s * (0.94 + warmth * 0.06));
    arr[idx * 3 + 2] = Math.min(1.05, s * (0.88 - warmth * 0.04));
  };

  // ============================================================================
  // 1. CLOSED THICK SCULPTED LEATHER BRIM + FRONT SCAR GROOVE + 3D WHIPSTITCHES
  // ============================================================================
  const brimInnerR = 0.39;
  const brimOuterRadius = (phi: number): number =>
    1.07 +
    0.045 * Math.cos(phi * 2 - 0.25) +
    0.026 * Math.sin(phi * 3 + 0.65) +
    0.015 * Math.cos(phi * 5 - 0.9) -
    0.018 * Math.cos(phi);

  const brimCenterY = (u: number, phi: number): number => {
    // Inner collar sits at y=0.078, mid-brim settles onto velvet tabletop (~0.042),
    // side wings curl upward, front visor waves asymmetrically
    const collarDrop = (1 - smoothstep(0, 0.34, u)) * 0.036;
    const sideCurl =
      Math.pow(Math.sin(phi), 2) * 0.092 * Math.pow(u, 1.45);
    const frontWave =
      gaussian2D(phi, 0, 0.05, 0, 0.62, 1) *
      (0.028 * Math.sin(phi * 3.2 + 0.35) * u - 0.008 * u);
    const backLift =
      gaussian2D(Math.abs(phi), 0, Math.PI, 0, 0.75, 1) * 0.052 * u * u;
    const radialPleats =
      (Math.sin(phi * 6 + 0.5) * 0.013 + Math.cos(phi * 9 - 0.8) * 0.007) *
      smoothstep(0.15, 0.95, u);
    return (
      0.043 + collarDrop + sideCurl + frontWave + backLift + radialPleats
    );
  };

  const brimScarIndent = (u: number, phi: number): number => {
    // Signature hand-sewn tear groove along the front-right/front brim
    const alongArc = gaussian2D(phi, u, 0.08, 0.74, 0.44, 0.055, -0.08);
    return alongArc * 0.013;
  };

  const brimThicknessHalf = (u: number): number => {
    const welt = smoothstep(0.78, 0.97, u) * 0.0075;
    return 0.0125 + welt;
  };

  const brimRadialSegs = isSoftwareGl ? 56 : 96;
  // Closed cross-section profile around brim:
  // underside inner (0..5) -> outer rolled welt (6..10) -> top outer-to-inner (11..18)
  const brimProfileSamples: { u: number; side: number; weltRim: number }[] = [
    { u: 0.0, side: -1.0, weltRim: 0 },
    { u: 0.22, side: -1.0, weltRim: 0 },
    { u: 0.48, side: -1.0, weltRim: 0 },
    { u: 0.74, side: -1.0, weltRim: 0 },
    { u: 0.92, side: -0.95, weltRim: 0.2 },
    { u: 0.985, side: -0.65, weltRim: 0.7 },
    { u: 1.0, side: 0.0, weltRim: 1.0 },
    { u: 0.985, side: 0.68, weltRim: 0.75 },
    { u: 0.91, side: 1.0, weltRim: 0.35 },
    { u: 0.78, side: 1.0, weltRim: 0 },
    { u: 0.64, side: 1.0, weltRim: 0 },
    { u: 0.48, side: 1.0, weltRim: 0 },
    { u: 0.32, side: 1.0, weltRim: 0 },
    { u: 0.16, side: 1.0, weltRim: 0 },
    { u: 0.0, side: 1.0, weltRim: 0 },
  ];

  const bProfCount = brimProfileSamples.length;
  const bStride = bProfCount;
  const brimVertCount = (brimRadialSegs + 1) * bStride;
  const brimPositions = new Float32Array(brimVertCount * 3);
  const brimUvs = new Float32Array(brimVertCount * 2);
  const brimColors = new Float32Array(brimVertCount * 3);

  for (let i = 0; i <= brimRadialSegs; i++) {
    const uPhi = i / brimRadialSegs;
    const phi = -Math.PI + uPhi * Math.PI * 2;
    const sp = Math.sin(phi);
    const cp = Math.cos(phi);
    const rOuter = brimOuterRadius(phi);

    for (let j = 0; j < bProfCount; j++) {
      const sample = brimProfileSamples[j];
      const u = sample.u;
      const r =
        brimInnerR + (rOuter - brimInnerR) * u + sample.weltRim * 0.008;
      const halfT = brimThicknessHalf(u);
      const scar = sample.side > 0 ? brimScarIndent(u, phi) : 0;
      const y = Math.max(
        0.029,
        brimCenterY(u, phi) + sample.side * halfT - scar,
      );

      const vIdx = i * bStride + j;
      brimPositions[vIdx * 3] = r * sp;
      brimPositions[vIdx * 3 + 1] = y;
      brimPositions[vIdx * 3 + 2] = r * cp;

      brimUvs[vIdx * 2] = 0.5 + (r * sp) * 0.46;
      brimUvs[vIdx * 2 + 1] = 0.5 + (r * cp) * 0.46;

      // Rich AO under the brim, deep AO at collar junction & scar groove, warm cognac welt
      const undersideDim = sample.side < 0 ? 0.42 : 1.0;
      const collarAO = 1.0 - (1 - smoothstep(0.0, 0.24, u)) * 0.42;
      const pleatCrease =
        0.92 + 0.14 * Math.sin(phi * 6 + 0.5) * smoothstep(0.2, 0.9, u);
      const scarAO = 1.0 - scar * 32.0;
      const weltBurnish = sample.weltRim * 0.16;
      const shade =
        undersideDim * collarAO * pleatCrease * scarAO + weltBurnish;
      setVertexLeatherShade(
        brimColors,
        vIdx,
        shade,
        sample.weltRim * 0.65 + (u > 0.6 ? 0.2 : 0),
      );
    }
  }

  const brimIndices: number[] = [];
  for (let i = 0; i < brimRadialSegs; i++) {
    for (let j = 0; j < bProfCount - 1; j++) {
      const a = i * bStride + j;
      const b = (i + 1) * bStride + j;
      const c = i * bStride + (j + 1);
      const d = (i + 1) * bStride + (j + 1);
      // Profile runs underside out -> welt up -> top in: (B - A) x (D - A) points outward!
      brimIndices.push(a, b, d, a, d, c);
    }
  }
  const brimGeo = new THREE.BufferGeometry();
  brimGeo.setAttribute('position', new THREE.BufferAttribute(brimPositions, 3));
  brimGeo.setAttribute('uv', new THREE.BufferAttribute(brimUvs, 2));
  brimGeo.setAttribute('color', new THREE.BufferAttribute(brimColors, 3));
  brimGeo.setIndex(brimIndices);
  brimGeo.computeVertexNormals();

  const brimMesh = new THREE.Mesh(brimGeo, leatherVertexMat);
  brimMesh.castShadow = !isSoftwareGl;
  brimMesh.receiveShadow = true;
  hatPivot.add(brimMesh);

  // Helper to evaluate exact top surface point on the brim
  const evalBrimTopPoint = (u: number, phi: number, lift = 0): THREE.Vector3 => {
    const r = brimInnerR + (brimOuterRadius(phi) - brimInnerR) * u;
    const y =
      brimCenterY(u, phi) + brimThicknessHalf(u) - brimScarIndent(u, phi) + lift;
    return new THREE.Vector3(r * Math.sin(phi), y, r * Math.cos(phi));
  };

  // Hand-sewn 3D curved waxed cobbler whipstitches & X-stitches along front brim scar
  const stitchCount = isSoftwareGl ? 8 : 13;
  for (let s = 0; s < stitchCount; s++) {
    const frac = s / (stitchCount - 1);
    const phiMid = -0.34 + frac * 0.82;
    const uCenter = 0.74 + (phiMid - 0.08) * 0.07;
    const tilt = (s % 2 === 0 ? 1 : -1) * 0.022;

    const pStart = evalBrimTopPoint(uCenter - 0.048, phiMid - 0.018, -0.002);
    const pPeak = evalBrimTopPoint(uCenter, phiMid + tilt * 0.5, 0.0095);
    const pEnd = evalBrimTopPoint(uCenter + 0.048, phiMid + 0.018, -0.002);

    const stitchCurve = new THREE.CatmullRomCurve3([pStart, pPeak, pEnd]);
    const stitchGeo = new THREE.TubeGeometry(stitchCurve, 6, 0.0052, 5, false);
    const stitchMesh = new THREE.Mesh(stitchGeo, waxCordMat);
    hatPivot.add(stitchMesh);

    if (s % 3 === 1) {
      // Cross-stitch X accent like hand-mended wizard leather
      const qStart = evalBrimTopPoint(uCenter - 0.044, phiMid + 0.024, -0.002);
      const qPeak = evalBrimTopPoint(uCenter, phiMid, 0.011);
      const qEnd = evalBrimTopPoint(uCenter + 0.044, phiMid - 0.024, -0.002);
      const crossGeo = new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([qStart, qPeak, qEnd]),
        6,
        0.0048,
        5,
        false,
      );
      hatPivot.add(new THREE.Mesh(crossGeo, waxCordMat));
    }
  }

  // ============================================================================
  // 2. UNIFIED SCULPTED ANTHROPOMORPHIC FACE & LOWER/MID CROWN (y = 0.06..0.81)
  // ============================================================================
  const crownRadSegs = isSoftwareGl ? 52 : 88;
  const crownHeightSegs = isSoftwareGl ? 38 : 64;
  const cStride = crownRadSegs + 1;
  const crownVertCount = (crownHeightSegs + 1) * cStride;
  const crownPositions = new Float32Array(crownVertCount * 3);
  const crownUvs = new Float32Array(crownVertCount * 2);
  const crownColors = new Float32Array(crownVertCount * 3);

  for (let iy = 0; iy <= crownHeightSegs; iy++) {
    const v = iy / crownHeightSegs;
    const yBase = 0.06 + v * 0.75; // 0.06 -> 0.81

    // Organic bell-to-cone taper with subtle neck tuck at top (v > 0.90) for seamless tipPivot overlap
    const neckTuck = smoothstep(0.88, 1.0, v) * 0.038;
    const baseRx = 0.485 * (1 - 0.43 * Math.pow(v, 0.92)) - neckTuck;
    const baseRz = 0.468 * (1 - 0.42 * Math.pow(v, 0.92)) - neckTuck;

    // Slight slouching S-sway in the lower/mid crown
    const swayX = -0.018 * Math.sin(v * Math.PI * 1.15);
    const swayZ = 0.024 * Math.sin(v * Math.PI * 0.95) - 0.015 * v;

    for (let ix = 0; ix <= crownRadSegs; ix++) {
      const u = ix / crownRadSegs;
      const phi = -Math.PI + u * Math.PI * 2;
      const sp = Math.sin(phi);
      const cp = Math.cos(phi);

      let dispR = 0;
      let dispY = 0;
      let cavityDarkness = 0;
      let ridgeBurnish = 0;

      // A) 360-degree aged slouching leather accordion & diagonal saddlebag folds
      const backMask = smoothstep(0.35, 1.15, Math.abs(phi));
      const slouchFoldA =
        Math.sin(v * 17.5 + Math.sin(phi * 2) * 1.4) * 0.018 * backMask;
      const slouchFoldB =
        Math.cos(v * 10.5 - phi * 3.0) * 0.014 * (0.4 + 0.6 * backMask);
      dispR += slouchFoldA + slouchFoldB;
      if (slouchFoldA + slouchFoldB < 0) {
        cavityDarkness += Math.abs(slouchFoldA + slouchFoldB) * 10.5;
      } else {
        ridgeBurnish += (slouchFoldA + slouchFoldB) * 8.0;
      }

      // B) Anthropomorphic Face Sculpting on +Z (|phi| < 1.25)
      if (Math.abs(phi) < 1.3) {
        // 1. Deep angled scowling eye-socket hollows (left & right)
        const leftEye = gaussian2D(phi, yBase, -0.305, 0.585, 0.175, 0.052, 0.34);
        const rightEye = gaussian2D(phi, yBase, 0.305, 0.592, 0.175, 0.052, -0.32);
        const eyeIndent = (leftEye + rightEye) * 0.092;
        dispR -= eyeIndent;
        dispY -= (leftEye + rightEye) * 0.012;
        cavityDarkness += (leftEye + rightEye) * 0.68;

        // Sharp upper eyelid crease under the overhanging V-brow
        const leftCrease = gaussian2D(phi, yBase, -0.29, 0.625, 0.21, 0.022, 0.34);
        const rightCrease = gaussian2D(phi, yBase, 0.29, 0.632, 0.21, 0.022, -0.32);
        dispR -= (leftCrease + rightCrease) * 0.032;
        cavityDarkness += (leftCrease + rightCrease) * 0.38;

        // 2. Pinched leather nose / glabellar scowl bridge between the eyes
        const noseBridge = gaussian2D(phi, yBase, -0.01, 0.555, 0.095, 0.085, 0.05);
        const noseTip = gaussian2D(phi, yBase, -0.015, 0.488, 0.125, 0.038, 0);
        dispR += noseBridge * 0.044 + noseTip * 0.036;
        ridgeBurnish += (noseBridge + noseTip) * 0.45;

        // 3. Prominent leather cheekbones & diagonal nasolabial / jowl folds
        const leftCheek = gaussian2D(phi, yBase, -0.46, 0.51, 0.19, 0.065, -0.28);
        const rightCheek = gaussian2D(phi, yBase, 0.46, 0.52, 0.19, 0.065, 0.28);
        dispR += (leftCheek + rightCheek) * 0.036;
        ridgeBurnish += (leftCheek + rightCheek) * 0.32;

        const leftNasoGroove = gaussian2D(phi, yBase, -0.42, 0.43, 0.22, 0.026, -0.58);
        const rightNasoGroove = gaussian2D(phi, yBase, 0.42, 0.44, 0.22, 0.026, 0.58);
        dispR -= (leftNasoGroove + rightNasoGroove) * 0.028;
        cavityDarkness += (leftNasoGroove + rightNasoGroove) * 0.42;

        // 4. Forehead worry wrinkles above the V-brow (y = 0.69..0.77)
        const foreheadMask = gaussian2D(phi, yBase, 0, 0.735, 0.52, 0.058, 0);
        const worryWave = Math.sin((yBase - 0.68) * 115 + Math.cos(phi * 3) * 0.8);
        dispR += worryWave * 0.012 * foreheadMask;
        if (worryWave < 0) {
          cavityDarkness += Math.abs(worryWave) * 0.26 * foreheadMask;
        } else {
          ridgeBurnish += worryWave * 0.22 * foreheadMask;
        }

        // 5. Wide crooked recessed mouth cavern (y ~ 0.37, |phi| < 0.58)
        const mouthCurveY =
          0.372 + 0.018 * Math.sin(phi * 2.6 + 0.3) - 0.028 * phi * phi;
        const mouthWidthMask = 1 - smoothstep(0.36, 0.62, Math.abs(phi));
        const mouthHeightGauss = Math.exp(
          -Math.pow((yBase - mouthCurveY) / 0.056, 2),
        );
        const mouthPocket = mouthWidthMask * mouthHeightGauss;
        dispR -= mouthPocket * 0.155;
        cavityDarkness += mouthPocket * 0.88;
      }

      // Deep neck crease at top of lower crown where upper cone overlaps
      const neckGroove = gaussian2D(v, 0, 0.92, 0, 0.045, 1);
      dispR -= neckGroove * 0.022;
      cavityDarkness += neckGroove * 0.36;

      // Collar tuck at very bottom
      const collarAO = (1 - smoothstep(0.0, 0.14, v)) * 0.34;
      cavityDarkness += collarAO;

      const rx = Math.max(0.12, baseRx + dispR);
      const rz = Math.max(0.12, baseRz + dispR);

      const vIdx = iy * cStride + ix;
      crownPositions[vIdx * 3] = swayX + rx * sp;
      crownPositions[vIdx * 3 + 1] = yBase + dispY;
      crownPositions[vIdx * 3 + 2] = swayZ + rz * cp;

      crownUvs[vIdx * 2] = u * 2.0;
      crownUvs[vIdx * 2 + 1] = v * 1.6;

      const shade = 1.0 - cavityDarkness * 0.72 + ridgeBurnish * 0.34;
      setVertexLeatherShade(crownColors, vIdx, shade, ridgeBurnish);
    }
  }

  const crownIndices: number[] = [];
  for (let iy = 0; iy < crownHeightSegs; iy++) {
    for (let ix = 0; ix < crownRadSegs; ix++) {
      const a = iy * cStride + ix;
      const b = iy * cStride + (ix + 1);
      const c = (iy + 1) * cStride + ix;
      const d = (iy + 1) * cStride + (ix + 1);
      // Outward winding: (dP/dPhi) x (dP/dy) = +Outward!
      crownIndices.push(a, b, d, a, d, c);
    }
  }

  const lowerCrownGeo = new THREE.BufferGeometry();
  lowerCrownGeo.setAttribute(
    'position',
    new THREE.BufferAttribute(crownPositions, 3),
  );
  lowerCrownGeo.setAttribute('uv', new THREE.BufferAttribute(crownUvs, 2));
  lowerCrownGeo.setAttribute(
    'color',
    new THREE.BufferAttribute(crownColors, 3),
  );
  lowerCrownGeo.setIndex(crownIndices);
  lowerCrownGeo.computeVertexNormals();

  const lowerCrownMesh = new THREE.Mesh(lowerCrownGeo, leatherVertexMat);
  lowerCrownMesh.castShadow = !isSoftwareGl;
  lowerCrownMesh.receiveShadow = true;
  hatPivot.add(lowerCrownMesh);

  // Dark inner throat lining inside the recessed mouth cavern so open-jaw speech reveals dark depth
  const throatGeo = new THREE.CylinderGeometry(
    0.22,
    0.26,
    0.22,
    20,
    1,
    false,
    -0.68,
    1.36,
  );
  const throatMesh = new THREE.Mesh(throatGeo, innerCavityMat);
  throatMesh.position.set(0, 0.365, 0.11);
  hatPivot.add(throatMesh);

  // ============================================================================
  // 3. GATHERED TWISTED HATBAND, SIDE WING-PLEAT FLAPS & TARNISHED BRONZE BUCKLE
  // ============================================================================
  for (let bandLayer = 0; bandLayer < 2; bandLayer++) {
    const bandPts: THREE.Vector3[] = [];
    const segs = 24;
    for (let k = 0; k <= segs; k++) {
      const t = k / segs;
      const phi = -Math.PI + t * Math.PI * 2;
      const r =
        0.482 +
        (bandLayer === 0 ? 0.016 : 0.008) +
        0.012 * Math.sin(phi * 3 + bandLayer * 1.7);
      const y =
        (bandLayer === 0 ? 0.105 : 0.162) +
        0.018 * Math.sin(phi * 2 - bandLayer * 1.2) +
        0.008 * Math.cos(phi * 5);
      bandPts.push(new THREE.Vector3(r * Math.sin(phi), y, r * Math.cos(phi)));
    }
    const bandFoldGeo = buildSculptedFoldGeometry(
      bandPts,
      isSoftwareGl ? 32 : 56,
      isSoftwareGl ? 8 : 12,
      (t, alpha) => ({
        rx:
          (bandLayer === 0 ? 0.044 : 0.036) *
          (0.88 + 0.22 * Math.sin(t * Math.PI * 6)),
        ry: bandLayer === 0 ? 0.048 : 0.04,
        shade: bandLayer === 0 ? 0.92 : 0.98 + 0.05 * Math.cos(alpha),
      }),
    );
    const bandFoldMesh = new THREE.Mesh(bandFoldGeo, leatherVertexMat);
    bandFoldMesh.castShadow = !isSoftwareGl;
    hatPivot.add(bandFoldMesh);
  }

  // Sculpted curved triangular leather side wing-pleat flaps peeling from the hatband
  for (const side of [-1, 1]) {
    const wingU = 10;
    const wingV = 8;
    const wStride = wingU + 1;
    const wPos = new Float32Array((wingV + 1) * wStride * 3);
    const wUv = new Float32Array((wingV + 1) * wStride * 2);
    const wCol = new Float32Array((wingV + 1) * wStride * 3);

    for (let iv = 0; iv <= wingV; iv++) {
      const fv = iv / wingV; // 0 (bottom folded into band) -> 1 (peeling upper wing tip)
      for (let iu = 0; iu <= wingU; iu++) {
        const fu = iu / wingU; // 0 (front) -> 1 (back)
        const taper = 1 - 0.58 * fv;
        const arcPhi =
          side * (1.22 + (fu - 0.5) * 0.56 * taper + fv * 0.08);
        const r =
          0.49 +
          fv * 0.145 * Math.sin(fu * Math.PI) +
          0.015 * Math.cos(fu * Math.PI * 2);
        const y =
          0.095 +
          fv * (0.165 + 0.045 * Math.sin(fu * Math.PI)) -
          0.018 * Math.pow(fu - 0.5, 2);

        const idx = iv * wStride + iu;
        wPos[idx * 3] = r * Math.sin(arcPhi);
        wPos[idx * 3 + 1] = y;
        wPos[idx * 3 + 2] = r * Math.cos(arcPhi);
        wUv[idx * 2] = fu * 0.5;
        wUv[idx * 2 + 1] = fv * 0.5;

        const edgeHighlight = 0.65 + 0.45 * fv;
        setVertexLeatherShade(wCol, idx, edgeHighlight, fv * 0.4);
      }
    }
    const wIdx: number[] = [];
    for (let iv = 0; iv < wingV; iv++) {
      for (let iu = 0; iu < wingU; iu++) {
        const a = iv * wStride + iu;
        const b = iv * wStride + (iu + 1);
        const c = (iv + 1) * wStride + iu;
        const d = (iv + 1) * wStride + (iu + 1);
        if (side > 0) {
          wIdx.push(a, b, d, a, d, c);
        } else {
          wIdx.push(a, d, b, a, c, d);
        }
      }
    }
    const wingGeo = new THREE.BufferGeometry();
    wingGeo.setAttribute('position', new THREE.BufferAttribute(wPos, 3));
    wingGeo.setAttribute('uv', new THREE.BufferAttribute(wUv, 2));
    wingGeo.setAttribute('color', new THREE.BufferAttribute(wCol, 3));
    wingGeo.setIndex(wIdx);
    wingGeo.computeVertexNormals();

    const wingMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: suedeColorTex,
      normalMap: suedeNormalTex,
      normalScale: new THREE.Vector2(1.4, 1.4),
      roughnessMap: suedeRoughnessTex,
      roughness: 0.84,
      metalness: 0.03,
      side: THREE.DoubleSide,
    });
    const wingMesh = new THREE.Mesh(wingGeo, wingMat);
    wingMesh.castShadow = !isSoftwareGl;
    hatPivot.add(wingMesh);
  }

  // Tarnished Hogwarts bronze hatband buckle & prong on front-left of collar (-0.72 rad)
  const buckleGroup = new THREE.Group();
  const bucklePhi = -0.72;
  buckleGroup.position.set(
    0.515 * Math.sin(bucklePhi),
    0.145,
    0.515 * Math.cos(bucklePhi),
  );
  buckleGroup.rotation.y = bucklePhi;
  buckleGroup.rotation.z = -0.14;
  buckleGroup.rotation.x = -0.12;

  const buckleFrame = new THREE.Mesh(
    new THREE.TorusGeometry(0.062, 0.011, 8, 4),
    antiqueBuckleMat,
  );
  buckleFrame.rotation.z = Math.PI / 4;
  buckleFrame.scale.set(0.95, 1.22, 0.7);
  buckleGroup.add(buckleFrame);

  const bucklePin = new THREE.Mesh(
    new THREE.CylinderGeometry(0.005, 0.003, 0.075, 6),
    antiqueBuckleMat,
  );
  bucklePin.rotation.z = Math.PI / 2 - 0.18;
  bucklePin.position.set(0.01, 0.004, 0.008);
  buckleGroup.add(bucklePin);
  hatPivot.add(buckleGroup);

  // ============================================================================
  // 4. ARTICULATED HEAVY SCOWLING V-BROW RIDGE (`browGroup` at (0, 0.65, 0.30))
  // ============================================================================
  // Note: ObservatoryCanvas animates browGroup.position.y around rest y = 0.65!
  const browGroup = new THREE.Group();
  browGroup.position.set(0, 0.65, 0.3);

  const mainBrowPts = [
    new THREE.Vector3(-0.31, 0.012, -0.085),
    new THREE.Vector3(-0.22, 0.032, 0.045),
    new THREE.Vector3(-0.105, -0.012, 0.118),
    new THREE.Vector3(-0.008, -0.052, 0.145), // Deep fierce central V-scowl overhang
    new THREE.Vector3(0.105, -0.006, 0.12),
    new THREE.Vector3(0.225, 0.042, 0.048), // Crooked higher right arch
    new THREE.Vector3(0.315, 0.018, -0.082),
  ];
  const mainBrowGeo = buildSculptedFoldGeometry(
    mainBrowPts,
    isSoftwareGl ? 24 : 44,
    isSoftwareGl ? 8 : 14,
    (t) => {
      const centerPinch = 1 - 0.22 * Math.exp(-Math.pow((t - 0.5) / 0.12, 2));
      const archSwell =
        1 +
        0.32 *
          (Math.exp(-Math.pow((t - 0.28) / 0.14, 2)) +
            Math.exp(-Math.pow((t - 0.72) / 0.14, 2)));
      return {
        rx: 0.038 * centerPinch * archSwell,
        ry: 0.033 * archSwell,
        shade: 1.06,
      };
    },
  );
  const mainBrowMesh = new THREE.Mesh(mainBrowGeo, leatherVertexMat);
  mainBrowMesh.castShadow = !isSoftwareGl;
  browGroup.add(mainBrowMesh);

  // Secondary upper brow leather fold nested above main V-brow
  const upperBrowPts = [
    new THREE.Vector3(-0.25, 0.052, -0.045),
    new THREE.Vector3(-0.13, 0.056, 0.078),
    new THREE.Vector3(0.0, 0.008, 0.118),
    new THREE.Vector3(0.135, 0.064, 0.08),
    new THREE.Vector3(0.255, 0.058, -0.042),
  ];
  const upperBrowGeo = buildSculptedFoldGeometry(
    upperBrowPts,
    isSoftwareGl ? 18 : 32,
    isSoftwareGl ? 7 : 11,
    () => ({ rx: 0.024, ry: 0.021, shade: 0.98 }),
  );
  const upperBrowMesh = new THREE.Mesh(upperBrowGeo, leatherVertexMat);
  browGroup.add(upperBrowMesh);

  hatPivot.add(browGroup);

  // ============================================================================
  // 5. CROOKED UPPER LIP OVERHANG & HINGED SPEAKING LOWER JAW (`jawGroup`)
  // ============================================================================
  const upperLipPts = [
    new THREE.Vector3(-0.265, 0.342, 0.295),
    new THREE.Vector3(-0.165, 0.388, 0.388),
    new THREE.Vector3(-0.025, 0.418, 0.436), // Crooked overhanging wizard upper lip peak
    new THREE.Vector3(0.145, 0.396, 0.392),
    new THREE.Vector3(0.265, 0.352, 0.298),
  ];
  const upperLipGeo = buildSculptedFoldGeometry(
    upperLipPts,
    isSoftwareGl ? 20 : 36,
    isSoftwareGl ? 8 : 13,
    (t) => {
      const midFullness = 0.78 + 0.42 * Math.sin(t * Math.PI);
      return {
        rx: 0.036 * midFullness,
        ry: 0.032 * midFullness,
        shade: 1.05,
      };
    },
  );
  const upperLipMesh = new THREE.Mesh(upperLipGeo, leatherVertexMat);
  upperLipMesh.castShadow = !isSoftwareGl;
  hatPivot.add(upperLipMesh);

  // Anatomical jaw hinge line at mouth corners (y=0.352, z=0.24) so positive rotation.x
  // swings the lower lip & chin naturally downward and slightly backward!
  const jawGroup = new THREE.Group();
  jawGroup.position.set(0, 0.352, 0.24);

  const lowerLipPts = [
    new THREE.Vector3(-0.245, -0.006, 0.065),
    new THREE.Vector3(-0.145, -0.018, 0.148),
    new THREE.Vector3(0.012, -0.024, 0.186),
    new THREE.Vector3(0.148, -0.014, 0.15),
    new THREE.Vector3(0.245, 0.002, 0.068),
  ];
  const lowerLipGeo = buildSculptedFoldGeometry(
    lowerLipPts,
    isSoftwareGl ? 18 : 34,
    isSoftwareGl ? 8 : 12,
    (t) => {
      const fullness = 0.76 + 0.38 * Math.sin(t * Math.PI);
      return {
        rx: 0.032 * fullness,
        ry: 0.029 * fullness,
        shade: 0.96,
      };
    },
  );
  const lowerLipMesh = new THREE.Mesh(lowerLipGeo, leatherVertexMat);
  lowerLipMesh.castShadow = !isSoftwareGl;
  jawGroup.add(lowerLipMesh);

  // Sculpted flexible chin & sub-mental throat leather apron inside jawGroup
  const chinU = 18;
  const chinV = 10;
  const chStride = chinU + 1;
  const chPos = new Float32Array((chinV + 1) * chStride * 3);
  const chUv = new Float32Array((chinV + 1) * chStride * 2);
  const chCol = new Float32Array((chinV + 1) * chStride * 3);
  for (let iv = 0; iv <= chinV; iv++) {
    const fv = iv / chinV; // 0 (bottom tuck into lower crown) -> 1 (joins lower lip)
    for (let iu = 0; iu <= chinU; iu++) {
      const fu = iu / chinU;
      const phi = -0.58 + fu * 1.16;
      const arch = Math.cos((phi / 0.58) * (Math.PI * 0.5));
      const yLocal = -0.145 + fv * (0.118 + 0.01 * Math.sin(phi * 2));
      const rCrown = 0.445 - fv * 0.03 + 0.018 * arch * Math.sin(fv * Math.PI);
      const xLocal = rCrown * Math.sin(phi);
      const zCrown = rCrown * Math.cos(phi) - 0.24;
      const zLip = 0.065 + 0.118 * arch;
      const zLocal = THREE.MathUtils.lerp(zCrown, zLip, smoothstep(0.15, 1.0, fv));

      const idx = iv * chStride + iu;
      chPos[idx * 3] = xLocal;
      chPos[idx * 3 + 1] = yLocal;
      chPos[idx * 3 + 2] = zLocal;
      chUv[idx * 2] = 0.35 + fu * 0.3;
      chUv[idx * 2 + 1] = fv * 0.25;

      const chinShade = 0.58 + 0.38 * fv * arch;
      setVertexLeatherShade(chCol, idx, chinShade, fv * 0.2);
    }
  }
  const chIndices: number[] = [];
  for (let iv = 0; iv < chinV; iv++) {
    for (let iu = 0; iu < chinU; iu++) {
      const a = iv * chStride + iu;
      const b = iv * chStride + (iu + 1);
      const c = (iv + 1) * chStride + iu;
      const d = (iv + 1) * chStride + (iu + 1);
      chIndices.push(a, b, d, a, d, c);
    }
  }
  const chinGeo = new THREE.BufferGeometry();
  chinGeo.setAttribute('position', new THREE.BufferAttribute(chPos, 3));
  chinGeo.setAttribute('uv', new THREE.BufferAttribute(chUv, 2));
  chinGeo.setAttribute('color', new THREE.BufferAttribute(chCol, 3));
  chinGeo.setIndex(chIndices);
  chinGeo.computeVertexNormals();
  jawGroup.add(new THREE.Mesh(chinGeo, leatherVertexMat));

  hatPivot.add(jawGroup);

  // ============================================================================
  // 6. BENT, SPIRAL-CREASED WIZARD CONE & HOOKED DROOPING TIP (`tipPivot`)
  // ============================================================================
  const tipPivot = new THREE.Group();
  tipPivot.position.set(0, 0.765, -0.012);

  // Spine & radius evaluator for upper cone (allocation-free scratch output)
  const coneScratch = { x: 0, y: 0, z: 0, shade: 1, burnish: 0 };
  const evalUpperConeSample = (
    t: number,
    phi: number,
    normalLift: number,
    out = coneScratch,
  ) => {
    const hookT = Math.max(0, t - 0.62) / 0.38;
    const spineX =
      -0.195 * Math.pow(t, 1.75) +
      0.032 * Math.sin(t * Math.PI * 1.8) -
      0.045 * Math.pow(hookT, 1.8);
    const spineY = -0.032 + 0.79 * t - 0.165 * Math.pow(hookT, 2.05);
    const spineZ = -0.125 * Math.pow(t, 1.5) - 0.085 * Math.pow(hookT, 1.55);

    const collarRoll = Math.exp(-Math.pow((t - 0.055) / 0.055, 2)) * 0.036;
    const baseR =
      0.278 * Math.pow(1 - t * 0.955, 0.88) + collarRoll + 0.005;

    const spiralFold1 =
      Math.sin(t * 21.0 + phi * 2.0 - 0.6) *
      0.021 *
      (1 - t * 0.55) *
      smoothstep(0.04, 0.2, t);
    const spiralFold2 =
      Math.cos(t * 12.5 - phi * 1.0 + 1.1) * 0.015 * (1 - t * 0.45);
    const pinchFlatten =
      1 - 0.22 * smoothstep(0.55, 1.0, t) * Math.cos(phi * 2);

    const r =
      Math.max(0.008, (baseR + spiralFold1 + spiralFold2) * pinchFlatten) +
      normalLift;
    const sp = Math.sin(phi);
    const cp = Math.cos(phi);

    const tiltSlopeX = -0.34 * Math.pow(t, 1.3);
    const tiltSlopeZ = -0.28 * Math.pow(t, 1.3);
    out.x = spineX + r * sp;
    out.z = spineZ + r * cp;
    out.y = spineY - (r * sp * tiltSlopeX + r * cp * tiltSlopeZ) * 0.35;

    const foldVal = spiralFold1 + spiralFold2;
    out.shade =
      0.92 +
      (foldVal > 0 ? foldVal * 8.5 : foldVal * 15.0) +
      collarRoll * 3.5 -
      (1 - smoothstep(0.0, 0.05, t)) * 0.35;
    out.burnish = Math.max(0, foldVal * 12.0 + collarRoll * 6.0);
    return out;
  };
  const evalUpperConePoint = (t: number, phi: number, normalLift = 0) => {
    const s = evalUpperConeSample(t, phi, normalLift);
    return { pos: new THREE.Vector3(s.x, s.y, s.z), shade: s.shade, burnish: s.burnish };
  };

  const coneRadSegs = isSoftwareGl ? 40 : 68;
  const coneHeightSegs = isSoftwareGl ? 30 : 52;
  const ucStride = coneRadSegs + 1;
  const ucVertCount = (coneHeightSegs + 1) * ucStride;
  const ucPos = new Float32Array(ucVertCount * 3);
  const ucUv = new Float32Array(ucVertCount * 2);
  const ucCol = new Float32Array(ucVertCount * 3);

  for (let iy = 0; iy <= coneHeightSegs; iy++) {
    const t = iy / coneHeightSegs;
    for (let ix = 0; ix <= coneRadSegs; ix++) {
      const u = ix / coneRadSegs;
      const phi = -Math.PI + u * Math.PI * 2;
      evalUpperConeSample(t, phi, 0, coneScratch);

      const idx = iy * ucStride + ix;
      ucPos[idx * 3] = coneScratch.x;
      ucPos[idx * 3 + 1] = coneScratch.y;
      ucPos[idx * 3 + 2] = coneScratch.z;
      ucUv[idx * 2] = u * 1.6;
      ucUv[idx * 2 + 1] = t * 1.6;

      setVertexLeatherShade(ucCol, idx, coneScratch.shade, coneScratch.burnish);
    }
  }

  const ucIndices: number[] = [];
  for (let iy = 0; iy < coneHeightSegs; iy++) {
    for (let ix = 0; ix < coneRadSegs; ix++) {
      const a = iy * ucStride + ix;
      const b = iy * ucStride + (ix + 1);
      const c = (iy + 1) * ucStride + ix;
      const d = (iy + 1) * ucStride + (ix + 1);
      ucIndices.push(a, b, d, a, d, c);
    }
  }

  const upperConeGeo = new THREE.BufferGeometry();
  upperConeGeo.setAttribute('position', new THREE.BufferAttribute(ucPos, 3));
  upperConeGeo.setAttribute('uv', new THREE.BufferAttribute(ucUv, 2));
  upperConeGeo.setAttribute('color', new THREE.BufferAttribute(ucCol, 3));
  upperConeGeo.setIndex(ucIndices);
  upperConeGeo.computeVertexNormals();

  const upperConeMesh = new THREE.Mesh(upperConeGeo, leatherVertexMat);
  upperConeMesh.castShadow = !isSoftwareGl;
  upperConeMesh.receiveShadow = true;
  tipPivot.add(upperConeMesh);

  // Raised 3D stitched leather side-seam running up the wizard cone
  const seamPts: THREE.Vector3[] = [];
  for (let k = 0; k <= 14; k++) {
    const t = 0.04 + (k / 14) * 0.88;
    seamPts.push(evalUpperConePoint(t, 0.92 - t * 0.35, 0.004).pos);
  }
  const coneSeamGeo = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(seamPts),
    isSoftwareGl ? 14 : 26,
    0.0055,
    5,
    false,
  );
  tipPivot.add(new THREE.Mesh(coneSeamGeo, waxCordMat));

  hatPivot.add(tipPivot);

  // ============================================================================
  // 7. THREE SURFACE-CONFORMED CURVED HOMESPUN PATCHES + PERIMETER STITCHES
  // ============================================================================
  const buildCurvedSurfacePatch = (
    parent: THREE.Group,
    evalPoint: (fu: number, fv: number, lift: number) => THREE.Vector3,
    flipWinding = false,
  ) => {
    const segs = isSoftwareGl ? 5 : 8;
    const stride = segs + 1;
    const count = stride * stride;
    const pArr = new Float32Array(count * 3);
    const uvArr = new Float32Array(count * 2);
    const colArr = new Float32Array(count * 3);

    for (let iv = 0; iv <= segs; iv++) {
      const fv = iv / segs;
      for (let iu = 0; iu <= segs; iu++) {
        const fu = iu / segs;
        // Edge-tapered pillowing so patch sits organically sewn onto the leather
        const borderDist = Math.min(fu, 1 - fu, fv, 1 - fv);
        const pillow = 0.002 + smoothstep(0, 0.22, borderDist) * 0.0075;
        const pt = evalPoint(fu, fv, pillow);

        const idx = iv * stride + iu;
        pArr[idx * 3] = pt.x;
        pArr[idx * 3 + 1] = pt.y;
        pArr[idx * 3 + 2] = pt.z;
        uvArr[idx * 2] = fu;
        uvArr[idx * 2 + 1] = fv;

        const edgeShade = 0.58 + smoothstep(0, 0.25, borderDist) * 0.46;
        colArr[idx * 3] = edgeShade * 1.04;
        colArr[idx * 3 + 1] = edgeShade * 0.96;
        colArr[idx * 3 + 2] = edgeShade * 0.9;
      }
    }

    const idxArr: number[] = [];
    for (let iv = 0; iv < segs; iv++) {
      for (let iu = 0; iu < segs; iu++) {
        const a = iv * stride + iu;
        const b = iv * stride + (iu + 1);
        const c = (iv + 1) * stride + iu;
        const d = (iv + 1) * stride + (iu + 1);
        if (flipWinding) {
          idxArr.push(a, d, b, a, c, d);
        } else {
          idxArr.push(a, b, d, a, d, c);
        }
      }
    }

    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pArr, 3));
    pGeo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
    pGeo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
    pGeo.setIndex(idxArr);
    pGeo.computeVertexNormals();

    const pMesh = new THREE.Mesh(pGeo, patchMat);
    pMesh.castShadow = !isSoftwareGl;
    parent.add(pMesh);

    // 3D cobbler perimeter stitches anchoring the patch into the leather
    if (!isSoftwareGl) {
      const stitchCoords: [number, number, number, number][] = [
        [0.2, 0.02, 0.2, -0.06],
        [0.5, 0.02, 0.5, -0.06],
        [0.8, 0.02, 0.8, -0.06],
        [0.2, 0.98, 0.2, 1.06],
        [0.5, 0.98, 0.5, 1.06],
        [0.8, 0.98, 0.8, 1.06],
        [0.02, 0.28, -0.06, 0.28],
        [0.02, 0.72, -0.06, 0.72],
        [0.98, 0.28, 1.06, 0.28],
        [0.98, 0.72, 1.06, 0.72],
      ];
      for (const [u0, v0, u1, v1] of stitchCoords) {
        const s0 = evalPoint(u0, v0, 0.0085);
        const sMid = evalPoint((u0 + u1) * 0.5, (v0 + v1) * 0.5, 0.012);
        const s1 = evalPoint(u1, v1, 0.001);
        const stGeo = new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3([s0, sMid, s1]),
          4,
          0.0038,
          4,
          false,
        );
        parent.add(new THREE.Mesh(stGeo, waxCordMat));
      }
    }
  };

  // Patch 1: Front-Left Brim Patch (phi ~ -0.96..-0.68)
  buildCurvedSurfacePatch(
    hatPivot,
    (fu, fv, lift) =>
      evalBrimTopPoint(0.46 + fv * 0.34, -0.98 + fu * 0.28, lift),
    true, // u_r increases outward while phi increases -> flip winding so normal points +Y
  );

  // Patch 2: Front-Right Brim Patch (phi ~ +0.66..+0.94)
  buildCurvedSurfacePatch(
    hatPivot,
    (fu, fv, lift) =>
      evalBrimTopPoint(0.48 + fv * 0.34, 0.66 + fu * 0.28, lift),
    true,
  );

  // Patch 3: Upper-Left Slouching Cone Patch (attached to tipPivot so it sways with the cone!)
  buildCurvedSurfacePatch(
    tipPivot,
    (fu, fv, lift) =>
      evalUpperConePoint(0.24 + fv * 0.24, -0.92 + fu * 0.58, lift).pos,
    false, // (dP/dPhi) x (dP/dt) points outward!
  );

  // Invisible Layer-1 Raycast Hitbox for hover & click-to-speak
  const hitbox = new THREE.Mesh(
    new THREE.CylinderGeometry(0.78, 1.08, 1.54, 14),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitbox.position.y = 0.74;
  hitbox.layers.set(1);
  hitbox.userData = { type: 'sorting_hat' };
  root.add(hitbox);

  return {
    root,
    hatPivot,
    tipPivot,
    browGroup,
    jawGroup,
    hitbox,
  };
}

/**
 * Builds the dark velvet-draped table surface on the central Dais with photo-matched props:
 * wax-sealed parchment letter, wooden wand, standing accordion-folded map, and hat contact shadow.
 */
export function buildVelvetTableWithPropsInto(
  group: THREE.Group,
  woodMat: THREE.Material,
  brassMat: THREE.Material,
  parchmentMat: THREE.Material,
  contactShadowTex: THREE.Texture,
  isSoftwareGl: boolean,
): void {
  const velvetMat = new THREE.MeshStandardMaterial({
    color: 0x0b0f1b,
    roughness: 0.92,
    metalness: 0.04,
  });

  // Tabletop & draped velvet cloth sitting cleanly over the Dais center
  const tablePedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(1.45, 1.65, 0.62, 28),
    woodMat,
  );
  tablePedestal.position.y = 0.31;
  tablePedestal.castShadow = !isSoftwareGl;
  tablePedestal.receiveShadow = true;
  group.add(tablePedestal);

  const velvetClothTop = new THREE.Mesh(
    new THREE.CylinderGeometry(1.78, 1.84, 0.14, 32),
    velvetMat,
  );
  velvetClothTop.position.y = 0.68;
  velvetClothTop.receiveShadow = true;
  group.add(velvetClothTop);

  // Rich ambient contact shadow directly beneath the wide Sorting Hat brim on top of the velvet cloth
  const hatTableShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.75, 2.75),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
    }),
  );
  hatTableShadow.rotation.x = -Math.PI / 2;
  hatTableShadow.position.y = 0.752;
  group.add(hatTableShadow);

  // Velvet draped skirt folds
  const velvetSkirt = new THREE.Mesh(
    new THREE.CylinderGeometry(1.84, 2.02, 0.48, 28, 1, true),
    velvetMat,
  );
  velvetSkirt.position.y = 0.44;
  group.add(velvetSkirt);

  // Prop 1 (Left of Hat): Wax-sealed Hogwarts letter + wand
  const letter = new THREE.Mesh(
    new THREE.BoxGeometry(0.44, 0.016, 0.3),
    parchmentMat,
  );
  letter.position.set(-1.12, 0.76, 0.42);
  letter.rotation.y = 0.42;
  group.add(letter);

  const waxSeal = new THREE.Mesh(
    new THREE.CylinderGeometry(0.052, 0.056, 0.014, 14),
    new THREE.MeshStandardMaterial({
      color: 0x881337,
      roughness: 0.32,
      metalness: 0.08,
    }),
  );
  waxSeal.position.set(-1.08, 0.774, 0.44);
  group.add(waxSeal);

  const wand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.011, 0.02, 0.68, 8),
    woodMat,
  );
  wand.rotation.z = Math.PI / 2;
  wand.rotation.y = 0.18;
  wand.position.set(-0.85, 0.77, 0.62);
  group.add(wand);

  // Prop 2 (Right of Hat): Standing folded Marauder-style golden parchment map
  const mapGroup = new THREE.Group();
  mapGroup.position.set(1.16, 0.89, 0.24);
  mapGroup.rotation.y = -0.35;
  for (let panel = -1; panel <= 1; panel++) {
    const pMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.28, 0.014),
      parchmentMat,
    );
    pMesh.position.set(panel * 0.15, 0, Math.abs(panel) * 0.045);
    pMesh.rotation.y = panel * 0.55;
    mapGroup.add(pMesh);
  }
  group.add(mapGroup);

  // Subtle brass corner filigree trim on velvet plinth
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(1.79, 0.018, 8, 48),
    brassMat,
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.72;
  group.add(rim);
}

/**
 * Builds a carved dark oak Hogwarts Library Bookcase Bay with molded cornice and antique tomes.
 */
export function buildLibraryBookcaseBayInto(
  group: THREE.Group,
  woodMat: THREE.Material,
  bookshelfMat: THREE.Material,
  brassMat: THREE.Material,
  isSoftwareGl: boolean,
): void {
  const bayWidth = 3.2;
  const bayHeight = 5.0;

  // Main oak backing frame
  const cabinetBody = new THREE.Mesh(
    new THREE.BoxGeometry(bayWidth, bayHeight, 0.44),
    woodMat,
  );
  cabinetBody.position.y = bayHeight / 2;
  cabinetBody.castShadow = !isSoftwareGl;
  cabinetBody.receiveShadow = true;
  group.add(cabinetBody);

  // Front recessed book spines face
  const spineFace = new THREE.Mesh(
    new THREE.PlaneGeometry(bayWidth - 0.34, bayHeight - 0.45),
    bookshelfMat,
  );
  spineFace.position.set(0, bayHeight / 2, 0.228);
  group.add(spineFace);

  // Side carved pilasters + crown cornice
  for (const side of [-1, 1]) {
    const pilaster = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, bayHeight + 0.1, 0.54),
      woodMat,
    );
    pilaster.position.set(side * (bayWidth / 2 - 0.08), bayHeight / 2, 0.04);
    group.add(pilaster);
  }

  const cornice = new THREE.Mesh(
    new THREE.BoxGeometry(bayWidth + 0.24, 0.28, 0.62),
    woodMat,
  );
  cornice.position.set(0, bayHeight + 0.1, 0.06);
  group.add(cornice);

  // Brass shelf plaque
  const plaque = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.1, 0.03),
    brassMat,
  );
  plaque.position.set(0, bayHeight - 0.12, 0.29);
  group.add(plaque);
}

export function buildArmillaryPortalRig(
  glowHaloTex: THREE.Texture,
  eclipticTex: THREE.Texture,
  brassMat: THREE.Material,
  darkMetalMat: THREE.Material,
  isSoftwareGl: boolean,
): ArmillaryPortalRig {
  const root = new THREE.Group();

  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.44, 0.58, 0.24, 24),
    darkMetalMat,
  );
  collar.position.y = -1.08;
  root.add(collar);

  const brassRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.47, 0.035, 12, 32),
    brassMat,
  );
  brassRim.rotation.x = Math.PI / 2;
  brassRim.position.y = -0.96;
  root.add(brassRim);

  for (let i = 0; i < 3; i++) {
    const angle = (i * Math.PI * 2) / 3;
    const strut = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.048, 0.88, 10),
      brassMat,
    );
    strut.position.set(Math.cos(angle) * 0.42, -0.64, Math.sin(angle) * 0.42);
    strut.rotation.z = Math.cos(angle) * 0.35;
    strut.rotation.x = -Math.sin(angle) * 0.35;
    root.add(strut);
  }

  const eclipticMat = new THREE.MeshStandardMaterial({
    map: eclipticTex,
    metalness: 0.86,
    roughness: 0.24,
  });
  const outerRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.14, 0.052, 16, 64),
    eclipticMat,
  );
  outerRing.castShadow = !isSoftwareGl;
  for (let r = 0; r < 12; r++) {
    const a = (r * Math.PI * 2) / 12;
    const rivet = new THREE.Mesh(
      new THREE.SphereGeometry(0.022, 8, 8),
      brassMat,
    );
    rivet.position.set(Math.cos(a) * 1.14, Math.sin(a) * 1.14, 0.052);
    outerRing.add(rivet);
  }
  root.add(outerRing);

  const silverRingMat = new THREE.MeshStandardMaterial({
    color: 0xc8ebff,
    emissive: 0x0284c7,
    emissiveIntensity: 0.42,
    metalness: 0.86,
    roughness: 0.18,
  });
  const middleRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.87, 0.038, 14, 56),
    silverRingMat,
  );
  middleRing.rotation.y = Math.PI / 3;
  middleRing.rotation.x = Math.PI / 5;
  for (let n = 0; n < 4; n++) {
    const a = (n * Math.PI) / 2;
    const starNode = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.072, 0),
      brassMat,
    );
    starNode.position.set(Math.cos(a) * 0.87, Math.sin(a) * 0.87, 0);
    middleRing.add(starNode);
  }
  root.add(middleRing);

  const cyanRingMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.75,
    metalness: 0.55,
    roughness: 0.14,
  });
  const innerRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.59, 0.028, 12, 48),
    cyanRingMat,
  );
  innerRing.rotation.x = -Math.PI / 3;
  root.add(innerRing);

  const axisRod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.02, 2.58, 10),
    brassMat,
  );
  axisRod.rotation.z = 0.26;
  root.add(axisRod);

  const finial = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.115, 0),
    cyanRingMat,
  );
  finial.position.set(-0.33, 1.28, 0);
  root.add(finial);

  const glassShellMat = new THREE.MeshPhysicalMaterial({
    color: 0xdcf5ff,
    roughness: 0.08,
    metalness: 0.05,
    transmission: isSoftwareGl ? 0 : 0.68,
    ior: 1.52,
    thickness: 0.45,
    transparent: true,
    opacity: isSoftwareGl ? 0.52 : 0.94,
    clearcoat: 1.0,
  });
  const glassShell = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.34, 1),
    glassShellMat,
  );
  root.add(glassShell);

  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0x22d3ee,
    emissiveIntensity: 1.3,
    roughness: 0.1,
    metalness: 0.1,
  });
  const coreCrystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.19, 0),
    coreMat,
  );
  root.add(coreCrystal);

  const auraSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowHaloTex,
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.44,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  auraSprite.scale.set(2.45, 2.45, 2.45);
  root.add(auraSprite);

  return {
    root,
    outerRing,
    middleRing,
    innerRing,
    coreCrystal,
    auraSprite,
    setActivationLevel: (level: number) => {
      silverRingMat.emissiveIntensity = 0.28 + level * 0.45;
      cyanRingMat.emissiveIntensity = 0.45 + level * 0.65;
      coreMat.emissiveIntensity = 0.8 + level * 0.85;
      (auraSprite.material as THREE.SpriteMaterial).opacity =
        0.22 + level * 0.3;
    },
  };
}

export function buildBrassTelescopeInto(
  group: THREE.Group,
  brassMat: THREE.Material,
  woodMat: THREE.Material,
  darkMetalMat: THREE.Material,
  isSoftwareGl: boolean,
): void {
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3 + 0.3;
    const legGroup = new THREE.Group();
    legGroup.rotation.y = a;

    const upperLeg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.03, 1.56, 10),
      woodMat,
    );
    upperLeg.position.set(0.32, 0.72, 0);
    upperLeg.rotation.z = 0.36;
    upperLeg.castShadow = !isSoftwareGl;
    legGroup.add(upperLeg);

    const brassTip = new THREE.Mesh(
      new THREE.ConeGeometry(0.032, 0.14, 8),
      brassMat,
    );
    brassTip.position.set(0.61, 0.06, 0);
    brassTip.rotation.z = Math.PI + 0.36;
    legGroup.add(brassTip);

    group.add(legGroup);
  }

  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.15, 0.18, 0.18, 16),
    brassMat,
  );
  hub.position.y = 1.44;
  group.add(hub);

  const yoke = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.26, 0.18),
    darkMetalMat,
  );
  yoke.position.y = 1.62;
  group.add(yoke);

  const counterWeightRod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.018, 0.45, 8),
    darkMetalMat,
  );
  counterWeightRod.position.set(0, 1.54, 0.18);
  counterWeightRod.rotation.x = 0.8;
  group.add(counterWeightRod);

  const counterWeight = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.09, 0.12, 14),
    darkMetalMat,
  );
  counterWeight.position.set(0, 1.38, 0.34);
  counterWeight.rotation.x = 0.8;
  group.add(counterWeight);

  const tubePivot = new THREE.Group();
  tubePivot.position.set(0, 1.72, 0);
  tubePivot.rotation.x = 0.62;
  tubePivot.rotation.z = 0.18;

  const mainTube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.115, 0.095, 1.55, 20),
    brassMat,
  );
  mainTube.castShadow = !isSoftwareGl;
  tubePivot.add(mainTube);

  const dewShield = new THREE.Mesh(
    new THREE.CylinderGeometry(0.135, 0.125, 0.34, 20),
    brassMat,
  );
  dewShield.position.y = 0.88;
  tubePivot.add(dewShield);

  const lensMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.38,
    roughness: 0.08,
    metalness: 0.14,
  });
  const objectiveLens = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 0.03, 18),
    lensMat,
  );
  objectiveLens.position.y = 0.94;
  tubePivot.add(objectiveLens);

  const eyepieceTube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.055, 0.36, 14),
    brassMat,
  );
  eyepieceTube.position.y = -0.9;
  tubePivot.add(eyepieceTube);

  const finder = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.025, 0.56, 12),
    brassMat,
  );
  finder.position.set(0.14, 0.15, 0);
  tubePivot.add(finder);

  group.add(tubePivot);
}

export function buildObservatoryLecternInto(
  group: THREE.Group,
  woodMat: THREE.Material,
  brassMat: THREE.Material,
  parchmentMat: THREE.Material,
  glowHaloTex: THREE.Texture,
  isSoftwareGl: boolean,
): void {
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.12, 0.65),
    woodMat,
  );
  base.position.y = 0.06;
  base.receiveShadow = true;
  group.add(base);

  const column = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.22, 1.02, 12),
    woodMat,
  );
  column.position.y = 0.62;
  column.castShadow = !isSoftwareGl;
  group.add(column);

  const deskTop = new THREE.Mesh(
    new THREE.BoxGeometry(1.18, 0.08, 0.78),
    woodMat,
  );
  deskTop.position.y = 1.15;
  deskTop.rotation.x = 0.14;
  deskTop.castShadow = !isSoftwareGl;
  deskTop.receiveShadow = true;
  group.add(deskTop);

  const mapSheet = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.02, 0.5),
    parchmentMat,
  );
  mapSheet.position.set(-0.14, 1.2, 0.02);
  mapSheet.rotation.x = 0.14;
  group.add(mapSheet);

  const bookColors = [0x6b1523, 0x164e3b, 0x1e3a6d];
  bookColors.forEach((hex, idx) => {
    const book = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.065, 0.36),
      new THREE.MeshStandardMaterial({
        color: hex,
        roughness: 0.75,
        metalness: 0.08,
      }),
    );
    book.position.set(0.36, 1.18 + idx * 0.068, 0.08);
    book.rotation.set(0.14, idx * 0.18 - 0.1, 0);
    group.add(book);
  });

  const lanternBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1, 0.12, 0.06, 12),
    brassMat,
  );
  lanternBase.position.set(0.38, 1.23, -0.2);
  group.add(lanternBase);

  const candle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.038, 0.042, 0.18, 10),
    new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.7 }),
  );
  candle.position.set(0.38, 1.34, -0.2);
  group.add(candle);

  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.026, 0.08, 8),
    new THREE.MeshBasicMaterial({ color: 0xffd166 }),
  );
  flame.position.set(0.38, 1.47, -0.2);
  group.add(flame);

  const warmHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowHaloTex,
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  warmHalo.position.set(0.38, 1.48, -0.2);
  warmHalo.scale.set(0.85, 0.85, 0.85);
  group.add(warmHalo);
}

export function buildSculptedOwlInto(
  group: THREE.Group,
  goldMat: THREE.Material,
  owlPlumageTex: THREE.Texture,
): void {
  const featherMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: owlPlumageTex,
    roughness: 0.74,
    metalness: 0.04,
  });

  const snowWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.68,
    metalness: 0.04,
  });

  const darkHornMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.32,
    metalness: 0.22,
  });

  const torsoProfile = [
    new THREE.Vector2(0.0, -0.34),
    new THREE.Vector2(0.16, -0.26),
    new THREE.Vector2(0.24, -0.02),
    new THREE.Vector2(0.22, 0.2),
    new THREE.Vector2(0.14, 0.3),
    new THREE.Vector2(0.0, 0.34),
  ];
  const body = new THREE.Mesh(
    new THREE.LatheGeometry(torsoProfile, 22),
    featherMat,
  );
  group.add(body);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.185, 20, 18),
    snowWhiteMat,
  );
  head.position.set(0, 0.38, 0.03);
  group.add(head);

  const facialDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.15, 0.15, 0.03, 18),
    snowWhiteMat,
  );
  facialDisc.rotation.x = Math.PI / 2;
  facialDisc.position.set(0, 0.38, 0.155);
  group.add(facialDisc);

  const beak = new THREE.Mesh(
    new THREE.ConeGeometry(0.034, 0.09, 8),
    darkHornMat,
  );
  beak.rotation.x = Math.PI / 2 + 0.32;
  beak.position.set(0, 0.345, 0.215);
  group.add(beak);

  const irisMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xb45309,
    emissiveIntensity: 0.38,
    roughness: 0.2,
  });
  for (const side of [-1, 1]) {
    const iris = new THREE.Mesh(
      new THREE.SphereGeometry(0.038, 14, 14),
      irisMat,
    );
    iris.position.set(side * 0.072, 0.4, 0.165);
    group.add(iris);

    const pupil = new THREE.Mesh(
      new THREE.SphereGeometry(0.02, 10, 10),
      darkHornMat,
    );
    pupil.position.set(side * 0.074, 0.4, 0.195);
    group.add(pupil);

    const brow = new THREE.Mesh(
      new THREE.BoxGeometry(0.075, 0.02, 0.03),
      snowWhiteMat,
    );
    brow.position.set(side * 0.07, 0.445, 0.185);
    brow.rotation.z = side * 0.22;
    group.add(brow);
  }

  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0.18);
  wingShape.quadraticCurveTo(0.16, 0.05, 0.14, -0.32);
  wingShape.quadraticCurveTo(0.04, -0.44, -0.02, -0.25);
  wingShape.closePath();

  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.045,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.015,
    bevelSegments: 2,
  });

  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(wingGeo, featherMat);
    wing.name = side === -1 ? 'owlLeftWing' : 'owlRightWing';
    wing.position.set(side * 0.22, 0.08, -0.02);
    wing.rotation.y = side * -0.48;
    wing.rotation.z = side * 0.08;
    if (side === -1) wing.scale.x = -1;
    group.add(wing);

    const talon = new THREE.Mesh(
      new THREE.TorusGeometry(0.038, 0.012, 6, 12, Math.PI * 1.25),
      goldMat,
    );
    talon.rotation.y = Math.PI / 2;
    talon.position.set(side * 0.085, -0.33, 0.02);
    group.add(talon);
  }

  const tailFan = new THREE.Mesh(
    new THREE.ConeGeometry(0.11, 0.28, 10),
    featherMat,
  );
  tailFan.rotation.x = -Math.PI + 0.35;
  tailFan.scale.set(1.3, 1, 0.32);
  tailFan.position.set(0, -0.28, -0.18);
  group.add(tailFan);
}
