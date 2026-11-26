import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures';

export interface TalkingPortraitRig {
  root: THREE.Group;
  portraitPivot: THREE.Group;
  browGroup: THREE.Group;
  jawGroup: THREE.Group;
  leftEyeLid: THREE.Mesh;
  rightEyeLid: THREE.Mesh;
  lampHalo: THREE.Sprite;
  hitbox: THREE.Mesh;
}

export interface CauldronBubble {
  mesh: THREE.Mesh;
  speed: number;
  radius: number;
  phase: number;
  baseAngle: number;
}

export interface PotionsCauldronRig {
  root: THREE.Group;
  liquidMesh: THREE.Mesh;
  bubbles: CauldronBubble[];
  glowHalo: THREE.Sprite;
  emberMat: THREE.MeshStandardMaterial;
  hitbox: THREE.Mesh;
  updatePotionShader: (
    elapsed: number,
    primaryHex: number,
    secondaryHex: number,
    glowHex: number,
    stirBoost: number,
  ) => void;
}

export interface FloatingCandleRef {
  group: THREE.Group;
  flame: THREE.Mesh;
  halo: THREE.Sprite;
  baseY: number;
  phase: number;
}

export interface RoomOfRequirementRig {
  root: THREE.Group;
  talkingPortrait: TalkingPortraitRig;
  cauldron: PotionsCauldronRig;
  floatingCandles: FloatingCandleRef[];
}

// Module-scope Color scratch helpers to avoid per-frame GC allocations
const _cPrimary = new THREE.Color(0x0f766e);
const _cSecondary = new THREE.Color(0x2dd4bf);
const _cGlow = new THREE.Color(0x34d399);

function buildSubdividedLiquidDisc(
  radius: number,
  radialSegs: number,
  angularSegs: number,
): THREE.BufferGeometry {
  const stride = angularSegs + 1;
  const vertCount = (radialSegs + 1) * stride;
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);

  for (let ir = 0; ir <= radialSegs; ir++) {
    const fr = ir / radialSegs;
    const r = fr * radius;
    for (let ia = 0; ia <= angularSegs; ia++) {
      const fa = ia / angularSegs;
      const theta = fa * Math.PI * 2;
      const x = Math.cos(theta) * r;
      const z = Math.sin(theta) * r;
      const idx = ir * stride + ia;

      positions[idx * 3] = x;
      positions[idx * 3 + 1] = 0;
      positions[idx * 3 + 2] = z;

      normals[idx * 3] = 0;
      normals[idx * 3 + 1] = 1;
      normals[idx * 3 + 2] = 0;

      uvs[idx * 2] = 0.5 + (x / (radius * 2));
      uvs[idx * 2 + 1] = 0.5 + (z / (radius * 2));
    }
  }

  const indices: number[] = [];
  for (let ir = 0; ir < radialSegs; ir++) {
    for (let ia = 0; ia < angularSegs; ia++) {
      const a = ir * stride + ia;
      const b = ir * stride + (ia + 1);
      const c = (ir + 1) * stride + ia;
      const d = (ir + 1) * stride + (ia + 1);
      indices.push(a, d, b, a, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * Builds an ornate Gilded Hogwarts Talking Portrait mounted on a carved oak & stone
 * Room of Requirement gallery plinth. Bottom-center grounded at local y = 0.
 */
export function buildTalkingPortraitRig(
  slateStoneMat: THREE.Material,
  woodMat: THREE.Material,
  brassMat: THREE.Material,
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
): TalkingPortraitRig {
  const root = new THREE.Group();

  // Contact shadow on floor
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.3, 1.5),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  root.add(shadow);

  // Carved Stone & Dark Oak Archway Plinth (raises portrait into clean upper-mid viewport band)
  const wainscotBase = new THREE.Mesh(
    new THREE.BoxGeometry(1.92, 0.24, 0.76),
    slateStoneMat,
  );
  wainscotBase.position.y = 0.12;
  wainscotBase.receiveShadow = true;
  root.add(wainscotBase);

  const wainscotBody = new THREE.Mesh(
    new THREE.BoxGeometry(1.74, 1.32, 0.62),
    woodMat,
  );
  wainscotBody.position.y = 0.9;
  wainscotBody.castShadow = !isSoftwareGl;
  wainscotBody.receiveShadow = true;
  root.add(wainscotBody);

  const ledge = new THREE.Mesh(
    new THREE.BoxGeometry(1.98, 0.12, 0.78),
    slateStoneMat,
  );
  ledge.position.y = 1.62;
  ledge.receiveShadow = true;
  root.add(ledge);

  // Gothic backing arch column behind the gilded picture frame
  const backingPanel = new THREE.Mesh(
    new THREE.BoxGeometry(1.88, 2.08, 0.22),
    slateStoneMat,
  );
  backingPanel.position.set(0, 2.68, -0.14);
  backingPanel.castShadow = !isSoftwareGl;
  root.add(backingPanel);

  // Frame Center Group at y = 2.58m
  const frameGroup = new THREE.Group();
  frameGroup.position.set(0, 2.58, 0.02);
  root.add(frameGroup);

  const giltMat = new THREE.MeshStandardMaterial({
    color: 0xe7ba55,
    roughnessMap: textures.brassRoughness,
    metalness: 0.9,
    roughness: 0.24,
  });
  const crimsonVelvetMat = new THREE.MeshStandardMaterial({
    color: 0x521224,
    roughness: 0.88,
    metalness: 0.04,
  });

  const frameW = 1.44;
  const frameH = 1.82;
  const barThick = 0.14;

  // Mitered Baroque Gilt Frame Bars
  const topBar = new THREE.Mesh(
    new THREE.BoxGeometry(frameW + barThick, barThick, 0.13),
    giltMat,
  );
  topBar.position.y = frameH / 2;
  frameGroup.add(topBar);

  const botBar = new THREE.Mesh(
    new THREE.BoxGeometry(frameW + barThick, barThick, 0.13),
    giltMat,
  );
  botBar.position.y = -frameH / 2;
  frameGroup.add(botBar);

  for (const side of [-1, 1]) {
    const sideBar = new THREE.Mesh(
      new THREE.BoxGeometry(barThick, frameH - barThick, 0.13),
      giltMat,
    );
    sideBar.position.x = side * (frameW / 2);
    frameGroup.add(sideBar);
  }

  // Ornate Corner Rosette Cartouches
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const boss = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.11, 1),
        giltMat,
      );
      boss.scale.set(1, 1, 0.55);
      boss.position.set(sx * (frameW / 2), sy * (frameH / 2), 0.07);
      frameGroup.add(boss);
    }
  }

  // Inner Crimson Velvet Passe-Partout Liner
  const velvetBacking = new THREE.Mesh(
    new THREE.BoxGeometry(frameW - 0.12, frameH - 0.12, 0.05),
    crimsonVelvetMat,
  );
  velvetBacking.position.z = -0.01;
  frameGroup.add(velvetBacking);

  // Oil-Painted Canvas Backdrop
  const canvasMat = new THREE.MeshStandardMaterial({
    map: textures.portraitBackdropColor,
    roughness: 0.58,
    metalness: 0.05,
  });
  const paintingCanvas = new THREE.Mesh(
    new THREE.PlaneGeometry(frameW - 0.28, frameH - 0.3),
    canvasMat,
  );
  paintingCanvas.position.z = 0.025;
  frameGroup.add(paintingCanvas);

  // Engraved Brass Nameplate on lower frame
  const plaque = new THREE.Mesh(
    new THREE.BoxGeometry(0.54, 0.1, 0.04),
    brassMat,
  );
  plaque.position.set(0, -frameH / 2, 0.075);
  frameGroup.add(plaque);

  // Brass Picture Sconce Lamp mounted on top molding
  const lampNeck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.018, 0.34, 8),
    brassMat,
  );
  lampNeck.rotation.x = Math.PI / 2 - 0.32;
  lampNeck.position.set(0, frameH / 2 + 0.1, 0.18);
  frameGroup.add(lampNeck);

  const lampHood = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.065, 0.42, 12, 1, false, 0, Math.PI),
    giltMat,
  );
  lampHood.rotation.z = Math.PI / 2;
  lampHood.rotation.y = Math.PI;
  lampHood.position.set(0, frameH / 2 + 0.14, 0.32);
  frameGroup.add(lampHood);

  const lampHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: textures.glowHalo,
      color: 0xffd166,
      transparent: true,
      opacity: 0.38,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  lampHalo.position.set(0, frameH / 2 + 0.06, 0.32);
  lampHalo.scale.set(1.15, 1.15, 1.15);
  frameGroup.add(lampHalo);

  // ============================================================================
  // Sculpted 3D Expressive Living Wizard Portrait (`portraitPivot`)
  // ============================================================================
  const portraitPivot = new THREE.Group();
  portraitPivot.position.set(0, -0.04, 0.055);
  frameGroup.add(portraitPivot);

  const robeMat = new THREE.MeshStandardMaterial({
    color: 0x861f1f,
    roughness: 0.7,
    metalness: 0.08,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xf1c29b,
    roughness: 0.56,
    metalness: 0.02,
  });
  const silverHairMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.52,
    metalness: 0.08,
  });
  const eyeBlueMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.35,
    roughness: 0.16,
  });
  const wizardHatMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.78,
    metalness: 0.06,
  });

  // Robe Shoulders & Gold Embroidery Trim
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.44, 0.62, 18),
    robeMat,
  );
  torso.scale.set(1.05, 1, 0.38);
  torso.position.set(0, -0.34, 0.02);
  portraitPivot.add(torso);

  const sash = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.56, 0.14),
    giltMat,
  );
  sash.position.set(0, -0.34, 0.11);
  portraitPivot.add(sash);

  // Crisp Ruff Collar
  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.17, 0.036, 8, 20),
    silverHairMat,
  );
  collar.rotation.x = Math.PI / 2 - 0.18;
  collar.position.set(0, -0.04, 0.07);
  portraitPivot.add(collar);

  // Head Sphere
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 20, 18), skinMat);
  head.scale.set(0.92, 1.08, 0.72);
  head.position.set(0, 0.16, 0.08);
  portraitPivot.add(head);

  // Nose
  const nose = new THREE.Mesh(
    new THREE.ConeGeometry(0.032, 0.11, 8),
    skinMat,
  );
  nose.rotation.x = Math.PI / 2 - 0.25;
  nose.position.set(0, 0.15, 0.24);
  portraitPivot.add(nose);

  // Expressive Eyes & Blinking Eyelids
  const eyeLidMeshes: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const sclera = new THREE.Mesh(
      new THREE.SphereGeometry(0.036, 12, 10),
      silverHairMat,
    );
    sclera.position.set(side * 0.068, 0.21, 0.19);
    portraitPivot.add(sclera);

    const iris = new THREE.Mesh(
      new THREE.SphereGeometry(0.02, 10, 10),
      eyeBlueMat,
    );
    iris.position.set(side * 0.068, 0.21, 0.22);
    portraitPivot.add(iris);

    const lid = new THREE.Mesh(
      new THREE.BoxGeometry(0.076, 0.045, 0.04),
      skinMat,
    );
    lid.position.set(side * 0.068, 0.24, 0.205);
    lid.scale.y = 0.08;
    portraitPivot.add(lid);
    eyeLidMeshes.push(lid);

    // Half-moon spectacles rim
    const glassRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.046, 0.007, 6, 16),
      giltMat,
    );
    glassRim.position.set(side * 0.068, 0.205, 0.228);
    portraitPivot.add(glassRim);
  }

  // Animated Silver Eyebrows (`browGroup`)
  const browGroup = new THREE.Group();
  browGroup.position.set(0, 0.27, 0.215);
  for (const side of [-1, 1]) {
    const brow = new THREE.Mesh(
      new THREE.BoxGeometry(0.095, 0.024, 0.03),
      silverHairMat,
    );
    brow.position.set(side * 0.068, 0, 0);
    brow.rotation.z = side * -0.14;
    browGroup.add(brow);
  }
  portraitPivot.add(browGroup);

  // Articulated Speaking Beard & Mustache Jaw (`jawGroup`)
  const jawGroup = new THREE.Group();
  jawGroup.position.set(0, 0.08, 0.17);

  for (const side of [-1, 1]) {
    const stache = new THREE.Mesh(
      new THREE.ConeGeometry(0.032, 0.15, 8),
      silverHairMat,
    );
    stache.rotation.z = side * (Math.PI / 2 - 0.35);
    stache.position.set(side * 0.065, 0.025, 0.04);
    jawGroup.add(stache);
  }

  const beard = new THREE.Mesh(
    new THREE.ConeGeometry(0.145, 0.34, 12),
    silverHairMat,
  );
  beard.rotation.x = Math.PI - 0.1;
  beard.scale.set(1.0, 1.0, 0.45);
  beard.position.set(0, -0.14, 0.01);
  jawGroup.add(beard);

  portraitPivot.add(jawGroup);

  // Tilted Velvet Wizard Cap with Gold Star Clasp
  const capBrim = new THREE.Mesh(
    new THREE.TorusGeometry(0.22, 0.038, 10, 24),
    wizardHatMat,
  );
  capBrim.rotation.x = Math.PI / 2 - 0.18;
  capBrim.position.set(0, 0.34, 0.06);
  portraitPivot.add(capBrim);

  const capCone = new THREE.Mesh(
    new THREE.ConeGeometry(0.21, 0.38, 16),
    wizardHatMat,
  );
  capCone.position.set(0.03, 0.5, 0.02);
  capCone.rotation.z = -0.16;
  capCone.rotation.x = -0.1;
  portraitPivot.add(capCone);

  const capStar = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.042, 0),
    giltMat,
  );
  capStar.position.set(0, 0.38, 0.22);
  portraitPivot.add(capStar);

  // Invisible Layer-1 Raycast Hitbox covering the portrait & plinth
  const hitbox = new THREE.Mesh(
    new THREE.BoxGeometry(1.75, 2.25, 0.8),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitbox.position.set(0, 2.55, 0.08);
  hitbox.layers.set(1);
  hitbox.userData = { type: 'talking_portrait' };
  root.add(hitbox);

  return {
    root,
    portraitPivot,
    browGroup,
    jawGroup,
    leftEyeLid: eyeLidMeshes[0],
    rightEyeLid: eyeLidMeshes[1],
    lampHalo,
    hitbox,
  };
}

/**
 * Builds the cast-iron bubbling Chameleon Potions Cauldron on an elevated stone
 * alchemy hearth, complete with custom `onBeforeCompile` animated ripple shader.
 */
export function buildPotionsCauldronRig(
  slateStoneMat: THREE.Material,
  brassMat: THREE.Material,
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
): PotionsCauldronRig {
  const root = new THREE.Group();

  // Floor Contact Shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.15, 2.15),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  root.add(shadow);

  // Elevated Carved Stone Alchemy Hearth Pedestal (height = 0.86m -> cauldron visible over HUD)
  const hearthBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.84, 0.96, 0.24, 16),
    slateStoneMat,
  );
  hearthBase.position.y = 0.12;
  hearthBase.receiveShadow = true;
  root.add(hearthBase);

  const hearthShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.68, 0.78, 0.56, 16),
    slateStoneMat,
  );
  hearthShaft.position.y = 0.52;
  hearthShaft.castShadow = !isSoftwareGl;
  hearthShaft.receiveShadow = true;
  root.add(hearthShaft);

  const hearthTopRim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.76, 0.72, 0.1, 20),
    slateStoneMat,
  );
  hearthTopRim.position.y = 0.84;
  hearthTopRim.receiveShadow = true;
  root.add(hearthTopRim);

  const hearthBrassCollar = new THREE.Mesh(
    new THREE.TorusGeometry(0.76, 0.025, 8, 32),
    brassMat,
  );
  hearthBrassCollar.rotation.x = Math.PI / 2;
  hearthBrassCollar.position.y = 0.89;
  root.add(hearthBrassCollar);

  // Glowing Hearth Coal Embers directly beneath the Cauldron
  const emberMat = new THREE.MeshStandardMaterial({
    color: 0x7c2d12,
    emissive: 0xf97316,
    emissiveIntensity: 1.45,
    roughness: 0.65,
  });
  const emberBed = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 0.5, 0.08, 16),
    emberMat,
  );
  emberBed.position.y = 0.91;
  root.add(emberBed);

  // Forged Wrought-Iron Tripod Legs supporting Cauldron above Embers
  const castIronMat = new THREE.MeshStandardMaterial({
    color: 0x161b26,
    roughnessMap: textures.cauldronIronRoughness,
    metalness: 0.86,
    roughness: 0.42,
  });

  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3 + 0.4;
    const leg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.046, 0.34, 8),
      castIronMat,
    );
    leg.position.set(Math.cos(a) * 0.42, 1.03, Math.sin(a) * 0.42);
    leg.rotation.z = Math.cos(a) * 0.25;
    leg.rotation.x = -Math.sin(a) * 0.25;
    root.add(leg);
  }

  // Sculpted Lathe Cast-Iron Cauldron Pot
  const potProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.26, 0.02),
    new THREE.Vector2(0.46, 0.15),
    new THREE.Vector2(0.54, 0.34),
    new THREE.Vector2(0.5, 0.52),
    new THREE.Vector2(0.43, 0.62),
    new THREE.Vector2(0.49, 0.68),
    new THREE.Vector2(0.46, 0.72),
    new THREE.Vector2(0.39, 0.68),
    new THREE.Vector2(0.41, 0.5),
  ];
  const cauldronGeo = new THREE.LatheGeometry(
    potProfile,
    isSoftwareGl ? 24 : 38,
  );
  const cauldronBody = new THREE.Mesh(cauldronGeo, castIronMat);
  cauldronBody.position.y = 1.01;
  cauldronBody.castShadow = !isSoftwareGl;
  cauldronBody.receiveShadow = true;
  root.add(cauldronBody);

  // Brass Equatorial Collar & Rivets around the Cauldron Belly
  const bellyBand = new THREE.Mesh(
    new THREE.TorusGeometry(0.538, 0.022, 8, 36),
    brassMat,
  );
  bellyBand.rotation.x = Math.PI / 2;
  bellyBand.position.y = 1.36;
  root.add(bellyBand);

  for (let r = 0; r < 10; r++) {
    const a = (r * Math.PI * 2) / 10;
    const rivet = new THREE.Mesh(
      new THREE.SphereGeometry(0.018, 6, 6),
      brassMat,
    );
    rivet.position.set(Math.cos(a) * 0.555, 1.36, Math.sin(a) * 0.555);
    root.add(rivet);
  }

  // Swinging Forged Iron Ring Handles on Left & Right Sides
  for (const side of [-1, 1]) {
    const mount = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.08, 0.08),
      brassMat,
    );
    mount.position.set(side * 0.52, 1.48, 0);
    root.add(mount);

    const handleRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.11, 0.018, 8, 18),
      castIronMat,
    );
    handleRing.rotation.y = Math.PI / 2;
    handleRing.rotation.x = side * 0.22;
    handleRing.position.set(side * 0.58, 1.42, 0);
    root.add(handleRing);
  }

  // ============================================================================
  // Iridescent Chameleon Potion Liquid Disc with Custom `onBeforeCompile` Shader
  // ============================================================================
  const liquidUniforms = {
    uTime: { value: 0 },
    uPrimaryColor: { value: new THREE.Color(0x0f766e) },
    uSecondaryColor: { value: new THREE.Color(0x2dd4bf) },
    uStirBoost: { value: 0 },
  };

  const liquidMat = new THREE.MeshPhysicalMaterial({
    color: 0x2dd4bf,
    emissive: 0x0f766e,
    emissiveIntensity: 0.72,
    roughness: 0.14,
    metalness: 0.16,
    clearcoat: isSoftwareGl ? 0 : 1.0,
    clearcoatRoughness: 0.08,
  });

  liquidMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = liquidUniforms.uTime;
    shader.uniforms.uPrimaryColor = liquidUniforms.uPrimaryColor;
    shader.uniforms.uSecondaryColor = liquidUniforms.uSecondaryColor;
    shader.uniforms.uStirBoost = liquidUniforms.uStirBoost;

    shader.vertexShader =
      `
      uniform float uTime;
      uniform float uStirBoost;
      varying float vRadialRipple;
      varying vec2 vLiquidUv;
      ` + shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      vLiquidUv = uv;
      float rDist = length(position.xz);
      float angle = atan(position.z, position.x);
      float ripple = sin(rDist * 26.0 - uTime * (3.2 + uStirBoost * 4.5)) * 0.014
                   + cos(angle * 3.0 + uTime * 2.1 + rDist * 10.0) * 0.008;
      transformed.y += ripple * (1.0 + uStirBoost * 1.4);
      vRadialRipple = ripple;
      `,
    );

    shader.fragmentShader =
      `
      uniform float uTime;
      uniform vec3 uPrimaryColor;
      uniform vec3 uSecondaryColor;
      uniform float uStirBoost;
      varying float vRadialRipple;
      varying vec2 vLiquidUv;
      ` + shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
      #include <color_fragment>
      vec2 centeredUv = vLiquidUv - vec2(0.5);
      float rad = length(centeredUv) * 2.0;
      float swirl = sin(rad * 12.0 - uTime * 2.4 + atan(centeredUv.y, centeredUv.x) * 2.0);
      float mixFactor = clamp(0.5 + 0.5 * swirl + vRadialRipple * 22.0, 0.0, 1.0);
      vec3 magicMix = mix(uPrimaryColor, uSecondaryColor, mixFactor);
      diffuseColor.rgb = mix(magicMix, vec3(1.0, 0.96, 0.82), smoothstep(0.75, 1.0, mixFactor) * (0.35 + uStirBoost * 0.45));
      `,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `
      #include <emissivemap_fragment>
      vec2 eCentered = vLiquidUv - vec2(0.5);
      float eWave = 0.5 + 0.5 * sin(length(eCentered) * 22.0 - uTime * 3.0);
      totalEmissiveRadiance = mix(uPrimaryColor, uSecondaryColor, eWave) * (0.75 + uStirBoost * 0.85);
      `,
    );
  };

  const liquidGeo = buildSubdividedLiquidDisc(0.415, isSoftwareGl ? 10 : 16, 36);
  const liquidMesh = new THREE.Mesh(liquidGeo, liquidMat);
  liquidMesh.position.y = 1.61;
  root.add(liquidMesh);

  // Rising Translucent Iridescent Bubbles
  const bubbles: CauldronBubble[] = [];
  const bubbleMat = new THREE.MeshStandardMaterial({
    color: 0xa7f3d0,
    emissive: 0x34d399,
    emissiveIntensity: 0.78,
    roughness: 0.1,
    transparent: true,
    opacity: 0.78,
  });
  const bubbleGeo = new THREE.SphereGeometry(0.036, 10, 10);
  const bubbleCount = isSoftwareGl ? 6 : 12;
  for (let b = 0; b < bubbleCount; b++) {
    const mesh = new THREE.Mesh(bubbleGeo, bubbleMat);
    const radius = 0.08 + ((b * 0.097) % 0.26);
    const baseAngle = (b * 2.39996) % (Math.PI * 2);
    mesh.position.set(
      Math.cos(baseAngle) * radius,
      1.63 + (b % 4) * 0.14,
      Math.sin(baseAngle) * radius,
    );
    mesh.scale.setScalar(0.65 + (b % 3) * 0.35);
    root.add(mesh);
    bubbles.push({
      mesh,
      speed: 0.35 + (b % 5) * 0.09,
      radius,
      phase: b * 0.72,
      baseAngle,
    });
  }

  // Upward Iridescent Vapor Halo above Cauldron Rim
  const glowHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: textures.glowHalo,
      color: 0x34d399,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  glowHalo.position.set(0, 1.92, 0);
  glowHalo.scale.set(1.85, 1.85, 1.85);
  root.add(glowHalo);

  // Layer-1 Clickable Hitbox
  const hitbox = new THREE.Mesh(
    new THREE.CylinderGeometry(0.7, 0.78, 1.68, 14),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitbox.position.y = 0.98;
  hitbox.layers.set(1);
  hitbox.userData = { type: 'potions_cauldron' };
  root.add(hitbox);

  return {
    root,
    liquidMesh,
    bubbles,
    glowHalo,
    emberMat,
    hitbox,
    updatePotionShader: (
      elapsed,
      primaryHex,
      secondaryHex,
      glowHex,
      stirBoost,
    ) => {
      liquidUniforms.uTime.value = elapsed;
      liquidUniforms.uStirBoost.value = stirBoost;
      _cPrimary.setHex(primaryHex);
      _cSecondary.setHex(secondaryHex);
      _cGlow.setHex(glowHex);
      liquidUniforms.uPrimaryColor.value.lerp(_cPrimary, 0.1);
      liquidUniforms.uSecondaryColor.value.lerp(_cSecondary, 0.1);
      liquidMat.color.lerp(_cSecondary, 0.1);
      liquidMat.emissive.lerp(_cPrimary, 0.1);
      bubbleMat.color.lerp(_cSecondary, 0.1);
      bubbleMat.emissive.lerp(_cGlow, 0.1);
      (glowHalo.material as THREE.SpriteMaterial).color.lerp(_cGlow, 0.1);
    },
  };
}

/**
 * Builds the complete Room of Requirement Wing seamlessly complementing the Observatory
 * beside the Sorting Hat: Gothic stone archway, Apothecary Potion Rack, Curiosity Trunk,
 * Talking Portrait, Bubbling Potions Cauldron, and Enchanted Floating Candles.
 */
export function buildRoomOfRequirementRig(
  scene: THREE.Scene,
  slateStoneMat: THREE.Material,
  woodMat: THREE.Material,
  brassMat: THREE.Material,
  darkMetalMat: THREE.Material,
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
): RoomOfRequirementRig {
  const root = new THREE.Group();

  // 1. Talking Wizard Portrait placed visibly beside the Dais at (3.55, 0, -8.35)
  const talkingPortrait = buildTalkingPortraitRig(
    slateStoneMat,
    woodMat,
    brassMat,
    textures,
    isSoftwareGl,
  );
  talkingPortrait.root.position.set(3.55, 0, -8.35);
  talkingPortrait.root.rotation.y = -0.46;
  root.add(talkingPortrait.root);

  // 2. Elevated Potions Cauldron & Hearth beside the Sorting Hat Table at (2.42, 0, -6.15)
  const cauldron = buildPotionsCauldronRig(
    slateStoneMat,
    brassMat,
    textures,
    isSoftwareGl,
  );
  cauldron.root.position.set(2.42, 0, -6.15);
  root.add(cauldron.root);

  // 3. Carved Gothic Archway & Dark Oak Apothecary Shelf Bay on Right Wing (4.75, 0, -6.95)
  const apothecaryGroup = new THREE.Group();
  apothecaryGroup.position.set(4.75, 0, -6.85);
  apothecaryGroup.rotation.y = -0.78;

  const rackFrame = new THREE.Mesh(
    new THREE.BoxGeometry(1.95, 3.65, 0.44),
    woodMat,
  );
  rackFrame.position.y = 1.825;
  rackFrame.castShadow = !isSoftwareGl;
  rackFrame.receiveShadow = true;
  apothecaryGroup.add(rackFrame);

  // Recessed shelves + faceted colored glass potion phials (pooled 5 materials -> instant shader compile)
  const phialColors = [0x10b981, 0x38bdf8, 0xa855f7, 0xf59e0b, 0xef4444];
  const phialMaterials = phialColors.map(
    (hex) =>
      new THREE.MeshStandardMaterial({
        color: hex,
        emissive: hex,
        emissiveIntensity: 0.3,
        roughness: 0.12,
        metalness: 0.14,
        transparent: true,
        opacity: 0.86,
      }),
  );
  for (let shelfIdx = 0; shelfIdx < 3; shelfIdx++) {
    const sy = 1.05 + shelfIdx * 0.85;
    const shelfBoard = new THREE.Mesh(
      new THREE.BoxGeometry(1.86, 0.08, 0.56),
      woodMat,
    );
    shelfBoard.position.set(0, sy, 0.06);
    apothecaryGroup.add(shelfBoard);

    for (let p = 0; p < 4; p++) {
      const flaskMat = phialMaterials[(shelfIdx * 3 + p) % phialMaterials.length];
      const px = -0.6 + p * 0.4;
      const flaskBody = new THREE.Mesh(
        new THREE.CylinderGeometry(0.085, 0.115, 0.34, 10),
        flaskMat,
      );
      flaskBody.position.set(px, sy + 0.21, 0.18);
      apothecaryGroup.add(flaskBody);

      const cork = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.036, 0.08, 8),
        brassMat,
      );
      cork.position.set(px, sy + 0.41, 0.18);
      apothecaryGroup.add(cork);
    }
  }
  root.add(apothecaryGroup);

  // 4. Brass-Bound Hogwarts Curiosity Trunk grounded cleanly at (1.58, 0, -8.55)
  const trunkGroup = new THREE.Group();
  trunkGroup.position.set(1.58, 0, -8.55);
  trunkGroup.rotation.y = -0.25;

  const trunkBody = new THREE.Mesh(
    new THREE.BoxGeometry(1.12, 0.56, 0.66),
    woodMat,
  );
  trunkBody.position.y = 0.28;
  trunkBody.castShadow = !isSoftwareGl;
  trunkBody.receiveShadow = true;
  trunkGroup.add(trunkBody);

  const trunkLid = new THREE.Mesh(
    new THREE.CylinderGeometry(0.33, 0.33, 1.12, 12, 1, false, 0, Math.PI),
    woodMat,
  );
  trunkLid.rotation.z = Math.PI / 2;
  trunkLid.position.y = 0.56;
  trunkGroup.add(trunkLid);

  for (const sx of [-0.42, 0.42]) {
    const strap = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.62, 0.7),
      brassMat,
    );
    strap.position.set(sx, 0.32, 0);
    trunkGroup.add(strap);
  }
  const lock = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.16, 0.06),
    darkMetalMat,
  );
  lock.position.set(0, 0.52, 0.35);
  trunkGroup.add(lock);
  root.add(trunkGroup);

  // 5. Floating Enchanted Beeswax Candles illuminating the Room of Requirement
  const candleSpecs = [
    { x: 2.15, y: 3.38, z: -6.45, phase: 0.4 },
    { x: 3.05, y: 3.72, z: -7.15, phase: 1.7 },
    { x: 3.95, y: 3.95, z: -8.05, phase: 2.9 },
    { x: 4.45, y: 3.45, z: -6.25, phase: 4.1 },
    { x: 2.75, y: 3.98, z: -8.55, phase: 5.2 },
  ];
  const waxMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    roughness: 0.62,
    metalness: 0.02,
  });
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffe58f });
  const floatingCandles: FloatingCandleRef[] = [];

  for (const spec of candleSpecs) {
    const cg = new THREE.Group();
    cg.position.set(spec.x, spec.y, spec.z);

    const stick = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.044, 0.42, 10),
      waxMat,
    );
    cg.add(stick);

    const bobeche = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.04, 0.04, 10),
      brassMat,
    );
    bobeche.position.y = -0.21;
    cg.add(bobeche);

    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.026, 0.1, 8),
      flameMat,
    );
    flame.position.y = 0.27;
    cg.add(flame);

    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.glowHalo,
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.52,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    halo.position.y = 0.29;
    halo.scale.set(0.75, 0.75, 0.75);
    cg.add(halo);

    root.add(cg);
    floatingCandles.push({
      group: cg,
      flame,
      halo,
      baseY: spec.y,
      phase: spec.phase,
    });
  }

  scene.add(root);

  return {
    root,
    talkingPortrait,
    cauldron,
    floatingCandles,
  };
}
