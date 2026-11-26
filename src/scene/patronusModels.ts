import * as THREE from 'three';

export interface PatronusRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  orbitRingA: THREE.Mesh;
  orbitRingB: THREE.Mesh;
  auraSprite: THREE.Sprite;
  stardustPoints: THREE.Points;
  tailGroup?: THREE.Group;
  leftWing?: THREE.Group;
  rightWing?: THREE.Group;
  setGlowIntensity: (intensity: number) => void;
}

function createPatronusMaterials(isSoftwareGl: boolean) {
  const outerMat = new THREE.MeshPhysicalMaterial({
    color: 0xdff5ff,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.65,
    roughness: 0.14,
    metalness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    transmission: isSoftwareGl ? 0 : 0.42,
    ior: 1.45,
    thickness: 0.4,
    transparent: true,
    opacity: isSoftwareGl ? 0.86 : 0.9,
  });

  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0x7dd3fc,
    emissiveIntensity: 1.15,
    roughness: 0.1,
    metalness: 0.1,
  });

  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xbae6fd,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  return { outerMat, coreMat, ringMat };
}

function buildPatronusStardust(
  glowHaloTex: THREE.Texture,
  isSoftwareGl: boolean,
): THREE.Points {
  const count = isSoftwareGl ? 24 : 44;
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const r = 0.72 + (i % 4) * 0.22;
    pos[i * 3] = Math.cos(a) * r;
    pos[i * 3 + 1] = ((i % 7) - 3) * 0.16;
    pos[i * 3 + 2] = Math.sin(a) * r;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    size: 0.1,
    map: glowHaloTex,
    color: 0xa5f3fc,
    transparent: true,
    opacity: 0.75,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  return new THREE.Points(geo, mat);
}

/**
 * Builds a composite luminous silver-blue leaping Patronus Fox with stardust halo.
 */
export function buildPatronusFoxRig(
  glowHaloTex: THREE.Texture,
  isSoftwareGl: boolean,
): PatronusRig {
  const root = new THREE.Group();
  root.position.set(0, 2.75, -7.2);
  root.visible = false;

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const { outerMat, coreMat, ringMat } = createPatronusMaterials(isSoftwareGl);

  const torsoProfile = [
    new THREE.Vector2(0.0, -0.48),
    new THREE.Vector2(0.16, -0.36),
    new THREE.Vector2(0.24, -0.08),
    new THREE.Vector2(0.28, 0.22),
    new THREE.Vector2(0.21, 0.44),
    new THREE.Vector2(0.0, 0.52),
  ];
  const torso = new THREE.Mesh(
    new THREE.LatheGeometry(torsoProfile, 24),
    outerMat,
  );
  torso.rotation.x = Math.PI / 2 - 0.18;
  bodyGroup.add(torso);

  // Inner luminous spirit filament core
  const innerSpiritCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 14, 14),
    coreMat,
  );
  innerSpiritCore.scale.set(0.9, 0.9, 2.1);
  innerSpiritCore.position.set(0, 0.06, 0.06);
  bodyGroup.add(innerSpiritCore);

  const chestRuff = new THREE.Mesh(
    new THREE.ConeGeometry(0.24, 0.42, 14),
    coreMat,
  );
  chestRuff.position.set(0, 0.16, 0.34);
  chestRuff.rotation.x = -0.35;
  bodyGroup.add(chestRuff);

  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.17, 0.32, 14),
    outerMat,
  );
  neck.position.set(0, 0.34, 0.42);
  neck.rotation.x = 0.28;
  bodyGroup.add(neck);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 18, 16),
    outerMat,
  );
  head.scale.set(0.95, 0.88, 1.15);
  head.position.set(0, 0.52, 0.52);
  bodyGroup.add(head);

  const snout = new THREE.Mesh(
    new THREE.ConeGeometry(0.11, 0.3, 14),
    outerMat,
  );
  snout.rotation.x = Math.PI / 2 + 0.12;
  snout.position.set(0, 0.47, 0.72);
  bodyGroup.add(snout);

  const noseGem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.032, 0),
    coreMat,
  );
  noseGem.position.set(0, 0.45, 0.87);
  bodyGroup.add(noseGem);

  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(
      new THREE.ConeGeometry(0.075, 0.26, 8),
      outerMat,
    );
    ear.position.set(side * 0.11, 0.72, 0.46);
    ear.rotation.z = -side * 0.24;
    ear.rotation.x = 0.12;
    bodyGroup.add(ear);

    const innerEar = new THREE.Mesh(
      new THREE.ConeGeometry(0.04, 0.16, 6),
      coreMat,
    );
    innerEar.position.set(side * 0.11, 0.71, 0.48);
    innerEar.rotation.z = -side * 0.24;
    innerEar.rotation.x = 0.12;
    bodyGroup.add(innerEar);

    const eye = new THREE.Mesh(
      new THREE.SphereGeometry(0.026, 10, 10),
      coreMat,
    );
    eye.position.set(side * 0.085, 0.55, 0.66);
    bodyGroup.add(eye);
  }

  const legSpecs: { pos: [number, number, number]; rotX: number }[] = [
    { pos: [-0.14, -0.06, 0.36], rotX: -0.78 },
    { pos: [0.14, -0.06, 0.36], rotX: -0.62 },
    { pos: [-0.14, -0.14, -0.32], rotX: 0.82 },
    { pos: [0.14, -0.14, -0.32], rotX: 0.68 },
  ];
  for (const leg of legSpecs) {
    const limb = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.045, 0.36, 6, 10),
      outerMat,
    );
    limb.position.set(...leg.pos);
    limb.rotation.x = leg.rotX;
    bodyGroup.add(limb);
  }

  const tailGroup = new THREE.Group();
  tailGroup.position.set(0, 0.04, -0.46);
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0.18, -0.26),
    new THREE.Vector3(0.08, 0.38, -0.52),
    new THREE.Vector3(0.02, 0.44, -0.78),
  ]);
  const tailMesh = new THREE.Mesh(
    new THREE.TubeGeometry(tailCurve, 18, 0.115, 12, false),
    outerMat,
  );
  tailGroup.add(tailMesh);

  const tailTip = new THREE.Mesh(
    new THREE.ConeGeometry(0.11, 0.24, 12),
    coreMat,
  );
  tailTip.position.set(0.02, 0.46, -0.86);
  tailTip.rotation.x = -Math.PI / 2 - 0.15;
  tailGroup.add(tailTip);
  bodyGroup.add(tailGroup);

  const orbitRingA = new THREE.Mesh(
    new THREE.TorusGeometry(0.95, 0.016, 8, 48),
    ringMat,
  );
  orbitRingA.rotation.x = Math.PI / 2.6;
  root.add(orbitRingA);

  const orbitRingB = new THREE.Mesh(
    new THREE.TorusGeometry(1.18, 0.012, 8, 48),
    ringMat,
  );
  orbitRingB.rotation.y = Math.PI / 3;
  orbitRingB.rotation.x = -Math.PI / 4;
  root.add(orbitRingB);

  const stardustPoints = buildPatronusStardust(glowHaloTex, isSoftwareGl);
  root.add(stardustPoints);

  const auraSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowHaloTex,
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  auraSprite.scale.set(3.2, 3.2, 3.2);
  root.add(auraSprite);

  return {
    root,
    bodyGroup,
    orbitRingA,
    orbitRingB,
    auraSprite,
    stardustPoints,
    tailGroup,
    setGlowIntensity: (intensity: number) => {
      outerMat.emissiveIntensity = 0.45 + intensity * 0.45;
      coreMat.emissiveIntensity = 0.8 + intensity * 0.65;
      (auraSprite.material as THREE.SpriteMaterial).opacity =
        0.25 + intensity * 0.35;
    },
  };
}

/**
 * Builds a luminous soaring silver-blue Patronus Owl with sweeping wings and stardust halo.
 */
export function buildPatronusOwlRig(
  glowHaloTex: THREE.Texture,
  isSoftwareGl: boolean,
): PatronusRig {
  const root = new THREE.Group();
  root.position.set(0, 2.85, -7.2);
  root.visible = false;

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const { outerMat, coreMat, ringMat } = createPatronusMaterials(isSoftwareGl);

  const body = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 20, 18),
    outerMat,
  );
  body.scale.set(0.92, 1.4, 0.88);
  body.rotation.x = 0.25;
  bodyGroup.add(body);

  const chestCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 16, 14),
    coreMat,
  );
  chestCore.position.set(0, 0.06, 0.14);
  chestCore.scale.set(0.85, 1.15, 0.7);
  bodyGroup.add(chestCore);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.21, 18, 16),
    outerMat,
  );
  head.position.set(0, 0.42, 0.12);
  bodyGroup.add(head);

  const beak = new THREE.Mesh(
    new THREE.ConeGeometry(0.045, 0.12, 8),
    coreMat,
  );
  beak.rotation.x = Math.PI / 2 + 0.2;
  beak.position.set(0, 0.39, 0.33);
  bodyGroup.add(beak);

  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(
      new THREE.SphereGeometry(0.042, 12, 12),
      coreMat,
    );
    eye.position.set(side * 0.088, 0.45, 0.28);
    bodyGroup.add(eye);

    const tuft = new THREE.Mesh(
      new THREE.ConeGeometry(0.05, 0.16, 6),
      outerMat,
    );
    tuft.position.set(side * 0.14, 0.6, 0.06);
    tuft.rotation.z = -side * 0.42;
    bodyGroup.add(tuft);
  }

  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0.08);
  wingShape.quadraticCurveTo(0.45, 0.32, 1.05, 0.14);
  wingShape.quadraticCurveTo(0.82, -0.18, 0.42, -0.24);
  wingShape.quadraticCurveTo(0.18, -0.2, 0, -0.1);
  wingShape.closePath();

  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.028,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 2,
  });

  const leftWing = new THREE.Group();
  leftWing.position.set(-0.2, 0.16, 0.02);
  const lwMesh = new THREE.Mesh(wingGeo, outerMat);
  lwMesh.scale.x = -1;
  leftWing.add(lwMesh);
  bodyGroup.add(leftWing);

  const rightWing = new THREE.Group();
  rightWing.position.set(0.2, 0.16, 0.02);
  const rwMesh = new THREE.Mesh(wingGeo, outerMat);
  rightWing.add(rwMesh);
  bodyGroup.add(rightWing);

  const tailFan = new THREE.Mesh(
    new THREE.ConeGeometry(0.22, 0.44, 10),
    outerMat,
  );
  tailFan.rotation.x = -Math.PI / 2 - 0.35;
  tailFan.scale.set(1.4, 1, 0.35);
  tailFan.position.set(0, -0.34, -0.26);
  bodyGroup.add(tailFan);

  const orbitRingA = new THREE.Mesh(
    new THREE.TorusGeometry(1.05, 0.016, 8, 48),
    ringMat,
  );
  orbitRingA.rotation.x = Math.PI / 2.5;
  root.add(orbitRingA);

  const orbitRingB = new THREE.Mesh(
    new THREE.TorusGeometry(1.28, 0.012, 8, 48),
    ringMat,
  );
  orbitRingB.rotation.y = Math.PI / 3;
  orbitRingB.rotation.x = -Math.PI / 4;
  root.add(orbitRingB);

  const stardustPoints = buildPatronusStardust(glowHaloTex, isSoftwareGl);
  root.add(stardustPoints);

  const auraSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowHaloTex,
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  auraSprite.scale.set(3.4, 3.4, 3.4);
  root.add(auraSprite);

  return {
    root,
    bodyGroup,
    orbitRingA,
    orbitRingB,
    auraSprite,
    stardustPoints,
    leftWing,
    rightWing,
    setGlowIntensity: (intensity: number) => {
      outerMat.emissiveIntensity = 0.45 + intensity * 0.45;
      coreMat.emissiveIntensity = 0.8 + intensity * 0.65;
      (auraSprite.material as THREE.SpriteMaterial).opacity =
        0.25 + intensity * 0.35;
    },
  };
}
