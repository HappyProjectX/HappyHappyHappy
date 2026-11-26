import * as THREE from 'three';
import {
  buildArmillaryPortalRig,
  buildBrassTelescopeInto,
  buildLibraryBookcaseBayInto,
  buildObservatoryLecternInto,
  buildSculptedOwlInto,
  buildSortingHatRig,
  buildVelvetTableWithPropsInto,
  type ArmillaryPortalRig,
  type SortingHatRig,
} from './observatoryActors';
import {
  buildPatronusFoxRig,
  buildPatronusOwlRig,
  type PatronusRig,
} from './patronusModels';
import {
  buildRoomOfRequirementRig,
  type RoomOfRequirementRig,
} from './roomOfRequirement';
import {
  createGoblinVaultController,
  type GoblinVaultController,
} from './goblinVault';
import {
  createStoryActorsController,
  type StoryActorsController,
} from './storyActors';
import type { ProceduralTextureSet } from './textures';

export interface ObservatoryOwlRig {
  root: THREE.Group;
  owlBody: THREE.Group;
}

export interface ObservatoryWorld {
  skyDome: THREE.Mesh;
  auroraMeshes: THREE.Mesh[];
  starsInstanced: THREE.InstancedMesh;
  starAnchors: {
    x: number;
    y: number;
    z: number;
    baseScale: number;
    phase: number;
  }[];
  armillaryRig: ArmillaryPortalRig;
  owlRig: ObservatoryOwlRig;
  sortingHatRig: SortingHatRig;
  velvetTableGroup: THREE.Group;
  patronusFoxRig: PatronusRig;
  patronusOwlRig: PatronusRig;
  roomOfRequirement: RoomOfRequirementRig;
  storyActors: StoryActorsController;
  goblinVault: GoblinVaultController;
  daisOrbMat: THREE.MeshStandardMaterial;
  interactables: THREE.Object3D[];
  dispose: () => void;
}

export function buildObservatoryWorld(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
): ObservatoryWorld {
  const interactables: THREE.Object3D[] = [];

  const floorMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: textures.floorColor,
    normalMap: textures.floorNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: textures.floorRoughness,
    roughness: 0.36,
    metalness: 0.14,
    clearcoat: isSoftwareGl ? 0 : 0.68,
    clearcoatRoughness: 0.18,
    reflectivity: 0.82,
  });

  const slateStoneMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.stoneColor,
    normalMap: textures.stoneNormal,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughnessMap: textures.stoneRoughness,
    roughness: 0.85,
    metalness: 0.08,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xdfa93e,
    roughnessMap: textures.brassRoughness,
    metalness: 0.88,
    roughness: 0.28,
  });

  const woodMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.woodColor,
    normalMap: textures.woodNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.48,
    metalness: 0.05,
  });

  const bookshelfMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.bookshelfAtlas,
    roughness: 0.78,
    metalness: 0.06,
  });

  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x151f36,
    roughnessMap: textures.brassRoughness,
    metalness: 0.82,
    roughness: 0.38,
  });

  const parchmentMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.parchmentColor,
    roughness: 0.84,
    metalness: 0.02,
  });

  // 1. Cosmic Midnight Sky Sphere + Highland Mountain Ridge + Full Moon
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(48, 36, 24),
    new THREE.MeshBasicMaterial({
      map: textures.skyColor,
      side: THREE.BackSide,
      fog: false,
    }),
  );
  scene.add(skyDome);

  const moonGroup = new THREE.Group();
  moonGroup.position.set(11.5, 13.5, -34);
  const moonMesh = new THREE.Mesh(
    new THREE.SphereGeometry(2.35, 32, 24),
    new THREE.MeshStandardMaterial({
      map: textures.moonColor,
      emissive: 0xdbeafe,
      emissiveMap: textures.moonColor,
      emissiveIntensity: 0.92,
      roughness: 0.9,
      fog: false,
    }),
  );
  moonGroup.add(moonMesh);

  const moonGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: textures.glowHalo,
      color: 0xcbe8ff,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
  );
  moonGlow.scale.set(12, 12, 12);
  moonGroup.add(moonGlow);
  scene.add(moonGroup);

  const ridgeGeo = new THREE.CylinderGeometry(36, 39, 9.5, 36, 1, true);
  const ridgePos = ridgeGeo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < ridgePos.count; i++) {
    const vy = ridgePos.getY(i);
    if (vy > 0) {
      const vx = ridgePos.getX(i);
      const vz = ridgePos.getZ(i);
      const angle = Math.atan2(vz, vx);
      const peak =
        Math.sin(angle * 7) * 2.2 +
        Math.cos(angle * 13) * 1.1 +
        Math.sin(angle * 3) * 1.5;
      ridgePos.setY(i, vy + peak);
    }
  }
  ridgeGeo.computeVertexNormals();
  const mountainRing = new THREE.Mesh(
    ridgeGeo,
    new THREE.MeshStandardMaterial({
      color: 0x050b1c,
      roughness: 0.95,
      side: THREE.BackSide,
    }),
  );
  mountainRing.position.set(0, -1.5, -3.5);
  scene.add(mountainRing);

  // 2. Flowing Northern Lights Aurora Borealis Ribbons
  const auroraMeshes: THREE.Mesh[] = [];
  const auroraSpecs = [
    { radius: 24, height: 10.5, y: 13.5, rotY: -0.4 },
    { radius: 27, height: 12.0, y: 15.0, rotY: 0.9 },
    { radius: 30, height: 9.2, y: 12.0, rotY: 2.3 },
  ];
  for (const spec of auroraSpecs) {
    const aurMat = new THREE.MeshBasicMaterial({
      map: textures.auroraTexture,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    });
    const aurGeo = new THREE.CylinderGeometry(
      spec.radius,
      spec.radius * 0.92,
      spec.height,
      36,
      1,
      true,
      Math.PI * 0.68,
      Math.PI * 0.92,
    );
    const aurMesh = new THREE.Mesh(aurGeo, aurMat);
    aurMesh.position.set(0, spec.y, -4);
    aurMesh.rotation.y = spec.rotY;
    scene.add(aurMesh);
    auroraMeshes.push(aurMesh);
  }

  // 3. Twinkling Instanced Starfield above Open Oculus
  const starCount = isSoftwareGl ? 96 : 196;
  const starGeo = new THREE.OctahedronGeometry(0.068, 0);
  const starMat = new THREE.MeshBasicMaterial({
    color: 0xe0f7ff,
    fog: false,
  });
  const starsInstanced = new THREE.InstancedMesh(starGeo, starMat, starCount);
  starsInstanced.frustumCulled = false;

  const starAnchors: ObservatoryWorld['starAnchors'] = [];
  const dummy = new THREE.Object3D();
  for (let i = 0; i < starCount; i++) {
    const theta = (i * 2.39996) % (Math.PI * 2);
    const radius = 11 + ((i * 19) % 24);
    const y = 8.0 + ((i * 13) % 16);
    const x = Math.cos(theta) * radius;
    const z = Math.sin(theta) * radius - 4;
    const baseScale = 0.65 + (i % 5) * 0.25;
    starAnchors.push({ x, y, z, baseScale, phase: i * 0.67 });
    dummy.position.set(x, y, z);
    dummy.scale.setScalar(baseScale);
    dummy.updateMatrix();
    starsInstanced.setMatrixAt(i, dummy.matrix);
  }
  starsInstanced.computeBoundingSphere();
  scene.add(starsInstanced);

  // 4. Nero Marquina Marble Observatory Floor & Brass Inlays
  const floorMesh = new THREE.Mesh(new THREE.CircleGeometry(15.2, 64), floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.set(0, 0, -3.5);
  floorMesh.receiveShadow = true;
  scene.add(floorMesh);

  const brassInlayMat = new THREE.MeshStandardMaterial({
    color: 0xdfa93e,
    roughnessMap: textures.brassRoughness,
    metalness: 0.88,
    roughness: 0.24,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  for (const inlayRadius of [4.8, 8.6, 12.6]) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(inlayRadius - 0.05, inlayRadius + 0.05, 72),
      brassInlayMat,
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.012, -3.5);
    scene.add(ring);
  }

  // Carved Stone Parapet Wall
  const parapetWall = new THREE.Mesh(
    new THREE.CylinderGeometry(14.75, 14.95, 1.12, 48, 1, true),
    slateStoneMat,
  );
  parapetWall.position.set(0, 0.56, -3.5);
  parapetWall.receiveShadow = true;
  scene.add(parapetWall);

  const parapetInnerWall = new THREE.Mesh(
    new THREE.CylinderGeometry(14.35, 14.35, 1.12, 48, 1, true),
    slateStoneMat.clone(),
  );
  (parapetInnerWall.material as THREE.MeshStandardMaterial).side = THREE.BackSide;
  parapetInnerWall.position.set(0, 0.56, -3.5);
  scene.add(parapetInnerWall);

  const parapetCoping = new THREE.Mesh(
    new THREE.TorusGeometry(14.55, 0.26, 10, 64),
    slateStoneMat,
  );
  parapetCoping.rotation.x = Math.PI / 2;
  parapetCoping.position.set(0, 1.12, -3.5);
  scene.add(parapetCoping);

  // 5. Hogwarts Library Bookshelf Bays arranged in an arc behind the Dais (z = -12.8..-10.5)
  const bayAngles = [-0.62, -0.31, 0, 0.31, 0.62];
  for (const ang of bayAngles) {
    const bay = new THREE.Group();
    const r = 6.2;
    const bx = Math.sin(ang) * r;
    const bz = -7.2 - Math.cos(ang) * r;
    bay.position.set(bx, 0, bz);
    bay.lookAt(0, 0, -7.2);
    buildLibraryBookcaseBayInto(
      bay,
      woodMat,
      bookshelfMat,
      brassMat,
      isSoftwareGl,
    );
    scene.add(bay);
  }

  // 6. Central 2-Tier Stone Dais + Grounded Velvet Table & Props
  const daisGroup = new THREE.Group();
  daisGroup.position.set(0, 0, -7.2);

  const tier1 = new THREE.Mesh(
    new THREE.CylinderGeometry(3.4, 3.85, 0.22, 40),
    slateStoneMat,
  );
  tier1.position.y = 0.11;
  tier1.receiveShadow = true;
  daisGroup.add(tier1);

  const tier2 = new THREE.Mesh(
    new THREE.CylinderGeometry(2.55, 2.85, 0.22, 36),
    slateStoneMat,
  );
  tier2.position.y = 0.33;
  tier2.receiveShadow = true;
  daisGroup.add(tier2);

  const daisBrassRim = new THREE.Mesh(
    new THREE.TorusGeometry(2.58, 0.045, 12, 48),
    brassMat,
  );
  daisBrassRim.rotation.x = Math.PI / 2;
  daisBrassRim.position.y = 0.45;
  daisGroup.add(daisBrassRim);

  const daisOrbMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.65,
    roughness: 0.16,
    metalness: 0.3,
  });

  const centerShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 2.6),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    }),
  );
  centerShadow.rotation.x = -Math.PI / 2;
  centerShadow.position.y = 0.452;
  daisGroup.add(centerShadow);
  scene.add(daisGroup);

  const velvetTableGroup = new THREE.Group();
  velvetTableGroup.position.set(0, 0.44, -7.2);
  buildVelvetTableWithPropsInto(
    velvetTableGroup,
    woodMat,
    brassMat,
    parchmentMat,
    textures.contactShadow,
    isSoftwareGl,
  );
  scene.add(velvetTableGroup);

  // 7. Gothic Buttress Columns + Warm Lantern Sconces + Cupola Ribs
  const pierCount = 8;
  const ringRadius = 14.55;
  for (let i = 0; i < pierCount; i++) {
    const angle = (i * Math.PI * 2) / pierCount + Math.PI / 8;
    const px = Math.cos(angle) * ringRadius;
    const pz = Math.sin(angle) * ringRadius - 3.5;

    const pier = new THREE.Group();
    pier.position.set(px, 0, pz);
    pier.lookAt(0, 0, -3.5);

    const pBase = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 1.35, 1.15),
      slateStoneMat,
    );
    pBase.position.y = 0.675;
    pBase.castShadow = !isSoftwareGl;
    pBase.receiveShadow = true;
    pier.add(pBase);

    const pCol = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.4, 5.4, 12),
      slateStoneMat,
    );
    pCol.position.y = 3.95;
    pCol.castShadow = !isSoftwareGl;
    pier.add(pCol);

    const pCapital = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.42, 0.95),
      slateStoneMat,
    );
    pCapital.position.y = 6.75;
    pier.add(pCapital);

    const bracket = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.1, 0.48),
      brassMat,
    );
    bracket.position.set(0, 3.65, 0.45);
    pier.add(bracket);

    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.08, 0.22, 8),
      new THREE.MeshBasicMaterial({ color: 0xffd166 }),
    );
    flame.position.set(0, 3.85, 0.64);
    pier.add(flame);

    const warmHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.glowHalo,
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.34,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    warmHalo.position.set(0, 3.85, 0.64);
    warmHalo.scale.set(1.25, 1.25, 1.25);
    pier.add(warmHalo);

    scene.add(pier);
  }

  for (let i = 0; i < 4; i++) {
    const rib = new THREE.Mesh(
      new THREE.TorusGeometry(14.55, 0.22, 10, 44, Math.PI),
      darkMetalMat,
    );
    rib.position.set(0, 6.75, -3.5);
    rib.rotation.y = (i * Math.PI) / 4 + Math.PI / 8;
    scene.add(rib);
  }

  const oculusRing = new THREE.Mesh(
    new THREE.TorusGeometry(4.2, 0.2, 12, 48),
    brassMat,
  );
  oculusRing.rotation.x = Math.PI / 2;
  oculusRing.position.set(0, 20.1, -3.5);
  scene.add(oculusRing);

  // 8. Centerpiece Hero: Sculpted 3D Sorting Hat seated cleanly on Velvet Table
  const sortingHatRig = buildSortingHatRig(
    textures.suedeColor,
    textures.suedeNormal,
    textures.suedeRoughness,
    textures.burlapPatchColor,
    isSoftwareGl,
  );
  sortingHatRig.root.position.set(0, 1.154, -7.2);
  sortingHatRig.root.scale.setScalar(1.2);
  interactables.push(sortingHatRig.hitbox);
  scene.add(sortingHatRig.root);

  // 9. Armillary Portal Sphere (appears during active Magic Eye stages 1–3)
  const armillaryRig = buildArmillaryPortalRig(
    textures.glowHalo,
    textures.eclipticBand,
    brassMat,
    darkMetalMat,
    isSoftwareGl,
  );
  armillaryRig.root.position.set(0, 2.35, -7.2);
  armillaryRig.root.visible = false;
  scene.add(armillaryRig.root);

  // 10. Grounded Antique Brass Equatorial Telescope (Left Astronomy Wing)
  const telescopeGroup = new THREE.Group();
  telescopeGroup.position.set(-3.85, 0, -6.55);
  telescopeGroup.rotation.y = 0.62;
  buildBrassTelescopeInto(
    telescopeGroup,
    brassMat,
    woodMat,
    darkMetalMat,
    isSoftwareGl,
  );
  const scopeShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.75, 1.75),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    }),
  );
  scopeShadow.rotation.x = -Math.PI / 2;
  scopeShadow.position.y = 0.015;
  telescopeGroup.add(scopeShadow);
  scene.add(telescopeGroup);

  // 11. Grounded Carved Oak Star-Chart Lectern + Warm Lantern (Left Astronomy Wing, tucked beside telescope)
  const lecternGroup = new THREE.Group();
  lecternGroup.position.set(-3.85, 0, -7.45);
  lecternGroup.rotation.y = 0.68;
  buildObservatoryLecternInto(
    lecternGroup,
    woodMat,
    brassMat,
    parchmentMat,
    textures.glowHalo,
    isSoftwareGl,
  );
  const lecternShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.4, 1.1),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    }),
  );
  lecternShadow.rotation.x = -Math.PI / 2;
  lecternShadow.position.y = 0.015;
  lecternGroup.add(lecternShadow);
  scene.add(lecternGroup);

  // 12. Hedwig Snowy Owl on Silver-Brass Perch beside Dais
  const owlRoot = new THREE.Group();
  owlRoot.position.set(-2.55, 0, -5.85);

  const perchBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.42, 0.16, 18),
    slateStoneMat,
  );
  perchBase.position.y = 0.08;
  perchBase.receiveShadow = true;
  owlRoot.add(perchBase);

  const perchShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 1.1),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    }),
  );
  perchShadow.rotation.x = -Math.PI / 2;
  perchShadow.position.y = 0.014;
  owlRoot.add(perchShadow);

  const perchPost = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.055, 1.55, 12),
    brassMat,
  );
  perchPost.position.y = 0.92;
  perchPost.castShadow = !isSoftwareGl;
  owlRoot.add(perchPost);

  const perchBar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.032, 0.88, 12),
    brassMat,
  );
  perchBar.rotation.z = Math.PI / 2;
  perchBar.position.y = 1.68;
  owlRoot.add(perchBar);

  const owlBody = new THREE.Group();
  owlBody.position.set(0, 2.04, 0);
  owlBody.rotation.y = 0.35;
  owlBody.scale.setScalar(1.08);
  buildSculptedOwlInto(owlBody, brassMat, textures.owlPlumage);
  owlRoot.add(owlBody);

  const scrollSheet = new THREE.Mesh(
    new THREE.BoxGeometry(0.58, 0.34, 0.024),
    parchmentMat,
  );
  scrollSheet.position.set(0, 1.44, 0.2);
  scrollSheet.rotation.y = 0.32;
  owlRoot.add(scrollSheet);
  scene.add(owlRoot);

  // 13. Patronus Finale Spirits (Fox & Owl) hovering above Dais
  const patronusFoxRig = buildPatronusFoxRig(textures.glowHalo, isSoftwareGl);
  patronusFoxRig.root.position.set(0, 3.05, -7.2);
  scene.add(patronusFoxRig.root);

  const patronusOwlRig = buildPatronusOwlRig(textures.glowHalo, isSoftwareGl);
  patronusOwlRig.root.position.set(0, 3.15, -7.2);
  scene.add(patronusOwlRig.root);

  // 14. Room of Requirement Wing beside the Sorting Hat Dais (Talking Portrait, Potions Cauldron, Phials, Candles)
  const roomOfRequirement = buildRoomOfRequirementRig(
    scene,
    slateStoneMat,
    woodMat,
    brassMat,
    darkMetalMat,
    textures,
    isSoftwareGl,
  );
  interactables.push(
    roomOfRequirement.talkingPortrait.hitbox,
    roomOfRequirement.cauldron.hitbox,
  );

  // 15. Surprise Story Actors (Dobby, Peeves Poltergeist, Flying Owl Crimson Letter)
  const storyActors = createStoryActorsController(scene, textures, isSoftwareGl);
  interactables.push(...storyActors.interactables);

  // 16. Goblin Gate, Standing Pigman Guard & Permanent Flying Daedalian Key
  const goblinVault = createGoblinVaultController(scene, textures, isSoftwareGl);
  interactables.push(...goblinVault.interactables);

  const dispose = () => {
    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
        if (!disposedGeos.has(obj.geometry)) {
          obj.geometry.dispose();
          disposedGeos.add(obj.geometry);
        }
        const mats = Array.isArray(obj.material)
          ? obj.material
          : [obj.material];
        for (const m of mats) {
          if (m && !disposedMats.has(m)) {
            m.dispose();
            disposedMats.add(m);
          }
        }
      } else if (obj instanceof THREE.Sprite) {
        if (!disposedMats.has(obj.material)) {
          obj.material.dispose();
          disposedMats.add(obj.material);
        }
      }
    });
  };

  return {
    skyDome,
    auroraMeshes,
    starsInstanced,
    starAnchors,
    armillaryRig,
    owlRig: { root: owlRoot, owlBody },
    sortingHatRig,
    velvetTableGroup,
    patronusFoxRig,
    patronusOwlRig,
    roomOfRequirement,
    storyActors,
    goblinVault,
    daisOrbMat,
    interactables,
    dispose,
  };
}
