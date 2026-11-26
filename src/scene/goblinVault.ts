import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { GamePhase } from '../game/rules';
import type { ProceduralTextureSet } from './textures';

export interface GoblinVaultCallbacks {
  onUnlockCutsceneStart?: () => void;
  onPigCatchKey?: () => void;
  onKeyInsertInLock?: () => void;
  onGateOpened?: () => void;
  onUnlockCutsceneEnd?: () => void;
  onSpawnSparkBurst?: (
    x: number,
    y: number,
    z: number,
    colorHex: number,
    isGold: boolean,
  ) => void;
}

export interface GoblinVaultUpdateInput {
  elapsed: number;
  dt: number;
  rawDt: number;
  phase: GamePhase;
  paused: boolean;
  reducedMotion: boolean;
  quest3Passed: boolean;
  isPigmanSpeaking?: boolean;
  callbacks?: GoblinVaultCallbacks;
}

export interface GoblinVaultController {
  root: THREE.Group;
  interactables: THREE.Object3D[];
  triggerPigmanReaction: () => void;
  triggerGateRattle: () => void;
  triggerKeyCatchSpin: () => void;
  isUnlocked: () => boolean;
  isCutsceneActive: () => boolean;
  update: (input: GoblinVaultUpdateInput) => void;
  dispose: () => void;
}

type KeyUnlockStage =
  | 'patrol'
  | 'pig_fetch_key'
  | 'pig_to_lock'
  | 'pig_unlocking'
  | 'door_opening'
  | 'celebrate_linger'
  | 'open';

// World placement in the unobstructed left-back wing of the Observatory
const GATE_WORLD_POS = new THREE.Vector3(-3.55, 0, -10.25);
const GATE_ROT_Y = 0.42;

const PIGMAN_HOME_POS = new THREE.Vector3(-2.38, 0, -8.65);
const PIGMAN_ROT_Y = 0.36;

// Safe patrol waypoints right in front of the Goblin Gate & beside the Velvet Dais
const PIGMAN_PATROL_POINTS = [
  new THREE.Vector3(-2.38, 0, -8.65),
  new THREE.Vector3(-2.92, 0, -8.98),
  new THREE.Vector3(-2.12, 0, -8.82),
  new THREE.Vector3(-2.62, 0, -8.48),
];

const _vKeyWorld = new THREE.Vector3();
const _vLockWorld = new THREE.Vector3();
const _vHandWorld = new THREE.Vector3();
const _vPigForward = new THREE.Vector3();
const _vPigLockStand = new THREE.Vector3();
const _vPigCelebrateStand = new THREE.Vector3();
const _vPigInterceptStand = new THREE.Vector3(-2.65, 0, -8.68);
const _vKeyInterceptWorld = new THREE.Vector3(-2.78, 1.06, -8.86);
const _vTmp = new THREE.Vector3();
const _qTurn = new THREE.Quaternion();
const _qArmOffset = new THREE.Quaternion();
const _eulerTmp = new THREE.Euler();
const _axisLocalNormal = new THREE.Vector3(0, 1, 0);

function smoothstep01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function disposeObjectTree(
  target: THREE.Object3D,
  sharedTextures: Set<THREE.Texture>,
) {
  const disposedGeos = new Set<THREE.BufferGeometry>();
  const disposedMats = new Set<THREE.Material>();
  const disposedTexs = new Set<THREE.Texture>();

  target.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (obj.geometry && !disposedGeos.has(obj.geometry)) {
        obj.geometry.dispose();
        disposedGeos.add(obj.geometry);
      }
      const mats = Array.isArray(obj.material)
        ? obj.material
        : [obj.material];
      for (const mat of mats) {
        if (!mat || disposedMats.has(mat)) continue;
        const std = mat as THREE.MeshStandardMaterial & {
          map?: THREE.Texture | null;
          normalMap?: THREE.Texture | null;
          roughnessMap?: THREE.Texture | null;
          metalnessMap?: THREE.Texture | null;
          emissiveMap?: THREE.Texture | null;
          aoMap?: THREE.Texture | null;
        };
        for (const tex of [
          std.map,
          std.normalMap,
          std.roughnessMap,
          std.metalnessMap,
          std.emissiveMap,
          std.aoMap,
        ]) {
          if (tex && !sharedTextures.has(tex) && !disposedTexs.has(tex)) {
            tex.dispose();
            disposedTexs.add(tex);
          }
        }
        mat.dispose();
        disposedMats.add(mat);
      }
    } else if (obj instanceof THREE.Sprite) {
      if (!disposedMats.has(obj.material)) {
        obj.material.dispose();
        disposedMats.add(obj.material);
      }
    }
  });
}

function calibrateLoadedMaterials(
  node: THREE.Object3D,
  isSoftwareGl: boolean,
  envMapIntensity: number,
  emissiveHex?: number,
  emissiveIntensity = 0,
) {
  node.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    child.castShadow = !isSoftwareGl;
    child.receiveShadow = true;
    const mats = Array.isArray(child.material)
      ? child.material
      : [child.material];
    for (const mat of mats) {
      if (!mat) continue;
      if (mat instanceof THREE.MeshStandardMaterial) {
        mat.envMapIntensity = envMapIntensity;
        if (emissiveHex !== undefined && emissiveIntensity > 0) {
          mat.emissive.setHex(emissiveHex);
          mat.emissiveIntensity = emissiveIntensity;
        }
        if (mat.map) {
          mat.map.colorSpace = THREE.SRGBColorSpace;
          mat.map.anisotropy = isSoftwareGl ? 1 : 4;
          mat.map.needsUpdate = true;
        }
        if (mat.normalMap) {
          mat.normalMap.anisotropy = isSoftwareGl ? 1 : 4;
        }
      }
      if (isSoftwareGl && mat instanceof THREE.MeshPhysicalMaterial) {
        mat.clearcoat = 0;
        mat.specularIntensity = 0.5;
      }
      mat.needsUpdate = true;
    }
  });
}

export function createGoblinVaultController(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
): GoblinVaultController {
  THREE.Cache.enabled = true;

  const sharedTextures = new Set<THREE.Texture>([
    textures.glowHalo,
    textures.contactShadow,
  ]);

  const root = new THREE.Group();
  scene.add(root);

  // Shared GLTFLoader configured with local MeshoptDecoder (zero external CDN)
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);

  let disposed = false;

  // ============================================================================
  // 1. GOBLIN VAULT GATE (/models/goblin_gate.glb)
  // ============================================================================
  const gateRoot = new THREE.Group();
  gateRoot.position.copy(GATE_WORLD_POS);
  gateRoot.rotation.y = GATE_ROT_Y;
  root.add(gateRoot);

  const gateModelHolder = new THREE.Group();
  gateRoot.add(gateModelHolder);

  // Subtle grounded contact shadow beneath the stone gate base
  const gateShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.5, 2.2),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    }),
  );
  gateShadow.rotation.x = -Math.PI / 2;
  gateShadow.position.set(0, 0.014, 0.08);
  gateRoot.add(gateShadow);

  // Radiant inner portal glow unveiled symmetrically inside the Goblin Gate arch on Quest 3 pass
  const portalDoorMat = new THREE.MeshBasicMaterial({
    color: 0x34d399,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const portalDoorGlow = new THREE.Mesh(
    new THREE.CircleGeometry(0.68, 28),
    portalDoorMat,
  );
  portalDoorGlow.position.set(0, 1.24, 0.24);
  portalDoorGlow.visible = false;
  gateRoot.add(portalDoorGlow);

  const portalHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: textures.glowHalo,
      color: 0xfde047,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  portalHalo.position.set(0, 1.24, 0.34);
  portalHalo.scale.set(1.85, 1.85, 1);
  gateRoot.add(portalHalo);

  // Dedicated Layer-1 hitbox for effortless clicks
  const gateHitbox = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 2.6, 1.1),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  gateHitbox.position.set(0, 1.35, 0.1);
  gateHitbox.layers.set(1);
  gateHitbox.userData = { type: 'goblin_gate' };
  gateRoot.add(gateHitbox);

  // Keyhole target anchor & Pigman approach spots in gateRoot local coordinates
  // True keyhole mesh (Cylinder) sits on the upper-left door at ~(-0.856, 1.677, 0.25)
  const lockLocalCenter = new THREE.Vector3(-0.856, 1.677, 0.29);
  const pigLockStandLocal = new THREE.Vector3(-1.22, 0, 1.02);
  const pigCelebrateLocal = new THREE.Vector3(-1.82, 0, 1.42);

  // Left & Right double-door hinge pivots + interior golden treasure hoard
  const leftDoorPivot = new THREE.Group();
  const rightDoorPivot = new THREE.Group();
  gateRoot.add(leftDoorPivot);
  gateRoot.add(rightDoorPivot);

  const treasureGroup = new THREE.Group();
  treasureGroup.visible = false;
  gateRoot.add(treasureGroup);

  const treasureLight = new THREE.PointLight(0xffcf5c, 0, 6.2, 1.6);
  treasureLight.position.set(0, 1.25, 0.42);
  gateRoot.add(treasureLight);

  interface TreasureSpark {
    mesh: THREE.Mesh;
    baseX: number;
    baseZ: number;
    phase: number;
    speed: number;
  }
  const treasureSparks: TreasureSpark[] = [];
  let treasureRelicCrown: THREE.Mesh | null = null;
  let treasureChamberY = 1.22;

  const buildTreasureInterior = (centerY: number, recessZ: number) => {
    treasureChamberY = centerY;
    treasureGroup.clear();
    treasureSparks.length = 0;

    // Deep obsidian vault chamber recess covering the back stone wall cleanly behind the open double doors
    const chamberMat = new THREE.MeshStandardMaterial({
      color: 0x070e1c,
      emissive: 0x241705,
      emissiveIntensity: 0.65,
      roughness: 0.82,
      metalness: 0.18,
      side: THREE.DoubleSide,
    });
    const chamberBack = new THREE.Mesh(
      new THREE.CircleGeometry(1.18, 32),
      chamberMat,
    );
    chamberBack.position.set(0, centerY, recessZ);
    treasureGroup.add(chamberBack);

    // Golden arched trim framing the glowing vault chamber interior
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0xe6b85c,
      emissive: 0x92400e,
      emissiveIntensity: 0.5,
      metalness: 0.85,
      roughness: 0.25,
    });
    const innerArch = new THREE.Mesh(
      new THREE.RingGeometry(1.06, 1.18, 32, 1, 0, Math.PI),
      trimMat,
    );
    innerArch.position.set(0, centerY, recessZ + 0.012);
    treasureGroup.add(innerArch);

    // Inner stone shelf/pedestal supporting the gold hoard
    const shelfMat = new THREE.MeshStandardMaterial({
      color: 0x262936,
      roughness: 0.72,
      metalness: 0.35,
    });
    const shelf = new THREE.Mesh(
      new THREE.CylinderGeometry(0.92, 1.0, 0.26, 22),
      shelfMat,
    );
    shelf.position.set(0, Math.max(0.32, centerY - 0.56), recessZ + 0.14);
    treasureGroup.add(shelf);

    const floorY = shelf.position.y + 0.13;

    // Gleaming Gringotts-style gold ingots & coin piles
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xf7c948,
      emissive: 0xb45309,
      emissiveIntensity: 0.58,
      metalness: 0.88,
      roughness: 0.2,
    });

    const ingotOffsets: Array<[number, number, number, number]> = [
      [-0.3, 0.05, 0.14, 0.28],
      [0.0, 0.05, 0.16, -0.15],
      [0.3, 0.05, 0.12, 0.42],
      [-0.16, 0.14, 0.14, -0.22],
      [0.16, 0.14, 0.13, 0.18],
      [0.01, 0.23, 0.14, 0.05],
    ];
    const ingotGeo = new THREE.BoxGeometry(0.26, 0.1, 0.14);
    for (const [ix, iy, iz, rotY] of ingotOffsets) {
      const ingot = new THREE.Mesh(ingotGeo, goldMat);
      ingot.position.set(ix, floorY + iy, recessZ + iz);
      ingot.rotation.y = rotY;
      treasureGroup.add(ingot);
    }

    // Coin stacks
    const coinGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.04, 14);
    const coinSpots: Array<[number, number, number]> = [
      [-0.52, 0.02, 0.16],
      [-0.47, 0.06, 0.14],
      [0.49, 0.02, 0.15],
      [0.44, 0.06, 0.13],
      [0.54, 0.03, 0.04],
      [-0.36, 0.02, 0.24],
      [0.28, 0.02, 0.25],
    ];
    for (const [cx, cy, cz] of coinSpots) {
      const coin = new THREE.Mesh(coinGeo, goldMat);
      coin.position.set(cx, floorY + cy, recessZ + cz);
      treasureGroup.add(coin);
    }

    // Emerald & Sapphire enchanted gems nestled on the gold pile
    const gemEmeraldMat = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x059669,
      emissiveIntensity: 1.0,
      roughness: 0.15,
      metalness: 0.25,
    });
    const gemSapphireMat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x0284c7,
      emissiveIntensity: 0.95,
      roughness: 0.15,
      metalness: 0.25,
    });
    const crystalGeo = new THREE.OctahedronGeometry(0.11, 0);

    const gemL = new THREE.Mesh(crystalGeo, gemEmeraldMat);
    gemL.position.set(-0.28, floorY + 0.18, recessZ + 0.22);
    gemL.scale.set(0.9, 1.35, 0.9);
    treasureGroup.add(gemL);

    const gemR = new THREE.Mesh(crystalGeo, gemSapphireMat);
    gemR.position.set(0.3, floorY + 0.17, recessZ + 0.21);
    gemR.scale.set(0.9, 1.3, 0.9);
    treasureGroup.add(gemR);

    // Floating enchanted chalice/crown relic at center of the opened safe
    treasureRelicCrown = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.2, 0),
      new THREE.MeshStandardMaterial({
        color: 0xfde047,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.15,
        roughness: 0.12,
        metalness: 0.8,
      }),
    );
    treasureRelicCrown.position.set(0, centerY + 0.08, recessZ + 0.16);
    treasureGroup.add(treasureRelicCrown);

    // Rising golden sparkle motes inside the vault mouth
    const sparkGeo = new THREE.OctahedronGeometry(0.028, 0);
    const sparkMat = new THREE.MeshBasicMaterial({
      color: 0xfff3cf,
      transparent: true,
      opacity: 0.9,
    });
    for (let i = 0; i < 10; i++) {
      const sp = new THREE.Mesh(sparkGeo, sparkMat);
      const bx = (Math.random() - 0.5) * 0.72;
      const bz = recessZ + (Math.random() - 0.3) * 0.18;
      sp.position.set(bx, floorY + 0.1, bz);
      treasureGroup.add(sp);
      treasureSparks.push({
        mesh: sp,
        baseX: bx,
        baseZ: bz,
        phase: i * 0.73,
        speed: 0.45 + (i % 4) * 0.14,
      });
    }

    treasureLight.position.set(0, centerY + 0.08, recessZ + 0.42);
    portalDoorGlow.position.set(0, centerY, recessZ + 0.02);
    portalHalo.position.set(0, centerY, recessZ + 0.22);
  };

  interface GateLockParts {
    gearSpinPivots: Array<{ pivot: THREE.Group; speedMul: number }>;
    lockBolts: Array<{ obj: THREE.Object3D; restPos: THREE.Vector3 }>;
    leftDoorPivot: THREE.Group;
    rightDoorPivot: THREE.Group;
  }
  let gateParts: GateLockParts | null = null;

  void MeshoptDecoder.ready.then(() => {
    if (disposed) return;
    loader.load(
      '/models/goblin_gate.glb',
      (gltf) => {
        if (disposed) {
          disposeObjectTree(gltf.scene, sharedTextures);
          return;
        }
        const gateScene = gltf.scene;

        // Remove baked ground shadow plane before measuring bounds so it doesn't shrink the gate
        const flatPlane = gateScene.getObjectByName('Plane');
        if (flatPlane) {
          flatPlane.removeFromParent();
          disposeObjectTree(flatPlane, sharedTextures);
        }

        calibrateLoadedMaterials(gateScene, isSoftwareGl, 1.35);

        // Normalize true gate height to ~2.72m and seat stone base flush on y = 0
        gateScene.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(gateScene);
        const size = box.getSize(new THREE.Vector3());
        const height = size.y || 1;
        const gateModelScale = 2.72 / height;

        const centerX = (box.min.x + box.max.x) * 0.5;
        const centerZ = (box.min.z + box.max.z) * 0.5;
        gateScene.scale.setScalar(gateModelScale);
        gateScene.position.set(
          -centerX * gateModelScale,
          -box.min.y * gateModelScale,
          -centerZ * gateModelScale,
        );
        gateModelHolder.add(gateScene);
        gateModelHolder.updateMatrixWorld(true);

        // Identify left vault door (Cube003 + top-left keyhole wheel) and right vault door (Cube013 + lower-right lock wheel)
        const leftDoorBody = gateScene.getObjectByName('Cube003') ?? null;
        const innerCircle = gateScene.getObjectByName('innercircle') ?? null;
        const outerCircle = gateScene.getObjectByName('outercircle_001') ?? null;
        const coreSphere = gateScene.getObjectByName('Sphere001') ?? null;
        const keyholeDisc = gateScene.getObjectByName('Cylinder') ?? null;

        const rightDoorBody = gateScene.getObjectByName('Cube013') ?? null;
        const rightWheelA = gateScene.getObjectByName('Cylinder003') ?? null;
        const rightWheelB = gateScene.getObjectByName('Cylinder004') ?? null;
        const rightSphere = gateScene.getObjectByName('Sphere002') ?? null;
        const boltTop = gateScene.getObjectByName('Cube010') ?? null;
        const boltBottom = gateScene.getObjectByName('Cube011') ?? null;

        gateRoot.updateMatrixWorld(true);
        const invGateMat = gateRoot.matrixWorld.clone().invert();
        const tmpBox = new THREE.Box3();
        const measureLocalBox = (obj: THREE.Object3D | null) => {
          const out = new THREE.Box3();
          if (!obj) return out;
          tmpBox.setFromObject(obj);
          if (!tmpBox.isEmpty()) {
            out.copy(tmpBox).applyMatrix4(invGateMat);
          }
          return out;
        };

        const leftBox = measureLocalBox(leftDoorBody);
        const rightBox = measureLocalBox(rightDoorBody);

        const doorCenterY =
          !leftBox.isEmpty() && !rightBox.isEmpty()
            ? (leftBox.min.y + leftBox.max.y) * 0.5
            : 1.24;
        const leftHingeX = leftBox.isEmpty() ? -1.45 : leftBox.min.x + 0.04;
        const rightHingeX = rightBox.isEmpty() ? 1.45 : rightBox.max.x - 0.04;
        const doorHingeZ = leftBox.isEmpty() ? 0.04 : leftBox.max.z;

        leftDoorPivot.position.set(leftHingeX, doorCenterY, doorHingeZ);
        rightDoorPivot.position.set(rightHingeX, doorCenterY, doorHingeZ);
        gateRoot.updateMatrixWorld(true);

        // Helper: wrap a lock wheel inside a centered pivot on its door leaf so it spins cleanly in place without offset drift
        const gearSpinPivots: Array<{ pivot: THREE.Group; speedMul: number }> = [];
        const attachCenteredSpinPart = (
          parentDoor: THREE.Group,
          node: THREE.Object3D | null,
          speedMul: number,
        ) => {
          if (!node) return;
          const b = measureLocalBox(node);
          if (b.isEmpty()) {
            parentDoor.attach(node);
            return;
          }
          const c = b.getCenter(new THREE.Vector3());
          const spinPivot = new THREE.Group();
          gateRoot.add(spinPivot);
          spinPivot.position.copy(c);
          gateRoot.updateMatrixWorld(true);
          spinPivot.attach(node);
          parentDoor.attach(spinPivot);
          gearSpinPivots.push({ pivot: spinPivot, speedMul });
        };

        // Attach left door body + centered top-left lock wheels
        if (leftDoorBody) leftDoorPivot.attach(leftDoorBody);
        attachCenteredSpinPart(leftDoorPivot, outerCircle, -0.85);
        attachCenteredSpinPart(leftDoorPivot, innerCircle, 1.35);
        attachCenteredSpinPart(leftDoorPivot, coreSphere, 1.6);
        attachCenteredSpinPart(leftDoorPivot, keyholeDisc, 2.0);

        // Attach right door body + centered lower-right lock wheels & bolts
        if (rightDoorBody) rightDoorPivot.attach(rightDoorBody);
        attachCenteredSpinPart(rightDoorPivot, rightWheelA, 0.9);
        attachCenteredSpinPart(rightDoorPivot, rightWheelB, -1.25);
        attachCenteredSpinPart(rightDoorPivot, rightSphere, 1.5);
        if (boltTop) rightDoorPivot.attach(boltTop);
        if (boltBottom) rightDoorPivot.attach(boltBottom);

        const lockBolts: Array<{ obj: THREE.Object3D; restPos: THREE.Vector3 }> =
          [];
        for (const boltObj of [boltTop, boltBottom]) {
          if (boltObj) {
            lockBolts.push({ obj: boltObj, restPos: boltObj.position.clone() });
          }
        }

        // Place obsidian treasure chamber just ahead of the back stone frame (hidden while doors are closed)
        const outerWallBox = measureLocalBox(gateScene.getObjectByName('Cube001') ?? null);
        const rotatorBox = measureLocalBox(gateScene.getObjectByName('Cube008') ?? null);
        const backZ = Math.max(
          outerWallBox.isEmpty() ? -0.04 : outerWallBox.max.z,
          rotatorBox.isEmpty() ? 0.031 : rotatorBox.max.z,
        );
        const recessZ = backZ + 0.012;
        buildTreasureInterior(doorCenterY, recessZ);

        gateParts = {
          gearSpinPivots,
          lockBolts,
          leftDoorPivot,
          rightDoorPivot,
        };

        // Measure the TRUE upper-left keyhole disc (Cylinder) in gateRoot local coordinates
        const keyholeTarget = keyholeDisc ?? coreSphere ?? innerCircle;
        if (keyholeTarget) {
          const kBox = measureLocalBox(keyholeTarget);
          if (!kBox.isEmpty()) {
            kBox.getCenter(lockLocalCenter);
            lockLocalCenter.z = kBox.max.z + 0.08;
            // Pigman stands to the left-front of the keyhole in clear 3/4 profile facing right-back into the lock!
            pigLockStandLocal.set(
              lockLocalCenter.x - 0.34,
              0,
              lockLocalCenter.z + 0.72,
            );
            // Then steps cleanly in front of the right open door so Pigman, both doors & treasure have zero overlap
            pigCelebrateLocal.set(0.95, 0, 2.04);
          }
        }
      },
      undefined,
      (err) => {
        console.error('[GoblinGate GLTF Load Error]', err);
      },
    );
  });

  // ============================================================================
  // 2. STANDING & PATROLLING PIGMAN GUARD (/models/pigman_guard.glb)
  // ============================================================================
  const pigRoot = new THREE.Group();
  pigRoot.position.copy(PIGMAN_HOME_POS);
  pigRoot.rotation.y = PIGMAN_ROT_Y;
  root.add(pigRoot);

  const pigBodyPivot = new THREE.Group();
  pigRoot.add(pigBodyPivot);

  const pigShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.35, 1.35),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    }),
  );
  pigShadow.rotation.x = -Math.PI / 2;
  pigShadow.position.y = 0.015;
  pigRoot.add(pigShadow);

  const pigSpeakAuraMat = new THREE.SpriteMaterial({
    map: textures.glowHalo,
    color: 0xfde047,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const pigSpeakAura = new THREE.Sprite(pigSpeakAuraMat);
  pigSpeakAura.position.set(0, 1.15, 0);
  pigSpeakAura.scale.set(1.9, 1.9, 1);
  pigRoot.add(pigSpeakAura);

  const pigHitbox = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.48, 0.96, 4, 8),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  pigHitbox.position.y = 0.85;
  pigHitbox.layers.set(1);
  pigHitbox.userData = { type: 'pigman_guard' };
  pigRoot.add(pigHitbox);

  let pigMixer: THREE.AnimationMixer | null = null;
  type PigAnimName = 'idle' | 'walk' | 'run';
  const pigActions: Partial<Record<PigAnimName, THREE.AnimationAction>> = {};
  let currentPigAnim: PigAnimName = 'idle';
  let pigRightHandBone: THREE.Object3D | null = null;
  let pigRightForearmBone: THREE.Object3D | null = null;
  let pigRightArmBone: THREE.Object3D | null = null;

  const switchPigAnim = (next: PigAnimName, duration = 0.26) => {
    if (currentPigAnim === next) return;
    const prevAction = pigActions[currentPigAnim];
    const nextAction = pigActions[next] ?? pigActions.idle;
    if (!nextAction) return;
    if (prevAction && prevAction !== nextAction) {
      prevAction.fadeOut(duration);
    }
    nextAction.reset().fadeIn(duration).play();
    currentPigAnim = next;
  };

  void MeshoptDecoder.ready.then(() => {
    if (disposed) return;
    loader.load(
      '/models/pigman_guard.glb',
      (gltf) => {
        if (disposed) {
          disposeObjectTree(gltf.scene, sharedTextures);
          return;
        }
        const pigScene = gltf.scene;

        // Strip two broken Sketchfab stray-scale meshes (40m Axe_UW.001 / -13m Hairs6_c3.007)
        for (const brokenName of ['Object_32', 'Object_44']) {
          const brokenNode = pigScene.getObjectByName(brokenName);
          if (brokenNode) {
            brokenNode.removeFromParent();
            disposeObjectTree(brokenNode, sharedTextures);
          }
        }

        calibrateLoadedMaterials(pigScene, isSoftwareGl, 1.32);

        pigScene.traverse((child) => {
          if (child instanceof THREE.SkinnedMesh) {
            child.frustumCulled = false;
          }
        });

        // Bind calm idle, patrolling walk, and excited run clips BEFORE computing skinned bounds
        const idleClip =
          gltf.animations.find((a) => a.name.endsWith('|pig_idle')) ??
          gltf.animations.find((a) => a.name.includes('pig_idle')) ??
          gltf.animations[0];
        const walkClip =
          gltf.animations.find((a) => a.name.includes('pig_walk')) ?? null;
        const runClip =
          gltf.animations.find((a) => a.name.includes('run_pig')) ?? null;

        if (idleClip) {
          pigMixer = new THREE.AnimationMixer(pigScene);
          const idleAction = pigMixer.clipAction(idleClip);
          idleAction.setLoop(THREE.LoopRepeat, Infinity);
          idleAction.timeScale = 0.95;
          idleAction.play();
          pigActions.idle = idleAction;

          if (walkClip) {
            const walkAction = pigMixer.clipAction(walkClip);
            walkAction.setLoop(THREE.LoopRepeat, Infinity);
            walkAction.timeScale = 0.95;
            pigActions.walk = walkAction;
          }
          if (runClip) {
            const runAction = pigMixer.clipAction(runClip);
            runAction.setLoop(THREE.LoopRepeat, Infinity);
            runAction.timeScale = 1.05;
            pigActions.run = runAction;
          }
          pigMixer.update(0.05);
        }

        // Compute true animated SkinnedMesh world bounds (immune to unskinned bind-pose inflation)
        pigScene.updateMatrixWorld(true);
        const realBox = new THREE.Box3();
        const vert = new THREE.Vector3();
        pigScene.traverse((obj) => {
          if (obj instanceof THREE.SkinnedMesh) {
            obj.skeleton.update();
            const posAttr = obj.geometry.getAttribute('position');
            if (!posAttr) return;
            for (let i = 0; i < posAttr.count; i += 2) {
              obj.getVertexPosition(i, vert);
              vert.applyMatrix4(obj.matrixWorld);
              realBox.expandByPoint(vert);
            }
          }
        });
        if (realBox.isEmpty()) {
          realBox.setFromObject(pigScene);
        }

        const size = realBox.getSize(new THREE.Vector3());
        const height = size.y || 1;
        const scaleFactor = 1.62 / height;

        const centerX = (realBox.min.x + realBox.max.x) * 0.5;
        const centerZ = (realBox.min.z + realBox.max.z) * 0.5;
        pigScene.scale.setScalar(scaleFactor);
        pigScene.position.set(
          -centerX * scaleFactor,
          -realBox.min.y * scaleFactor,
          -centerZ * scaleFactor,
        );
        pigBodyPivot.add(pigScene);

        // Cache right arm / forearm / hand bones so Pigman physically holds & turns the key
        pigRightArmBone = pigScene.getObjectByName('arm.R_029') ?? null;
        pigRightForearmBone = pigScene.getObjectByName('forearm.R_030') ?? null;
        pigRightHandBone = pigScene.getObjectByName('hand.R_031') ?? null;
      },
      undefined,
      (err) => {
        console.error('[PigmanGuard GLTF Load Error]', err);
      },
    );
  });

  // ============================================================================
  // 3. PERMANENT FLYING DAEDALIAN KEY NEAR GATE (/models/daedalian_key.glb)
  // ============================================================================
  const keyRoot = new THREE.Group();
  root.add(keyRoot);

  const keyHolder = new THREE.Group();
  keyRoot.add(keyHolder);

  const keyAura = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: textures.glowHalo,
      color: 0xfde047,
      transparent: true,
      opacity: 0.46,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  keyAura.scale.set(1.22, 1.22, 1.22);
  keyRoot.add(keyAura);

  const keyHitbox = new THREE.Mesh(
    new THREE.SphereGeometry(0.54, 10, 8),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  keyHitbox.layers.set(1);
  keyHitbox.userData = { type: 'golden_snitch' };
  keyRoot.add(keyHitbox);

  let keyMixer: THREE.AnimationMixer | null = null;
  let keyPivot: THREE.Group | null = null;

  loader.load(
    '/models/daedalian_key.glb',
    (gltf) => {
      if (disposed) {
        disposeObjectTree(gltf.scene, sharedTextures);
        return;
      }
      const rawKeyNode = gltf.scene.getObjectByName('group1');
      const targetNode = rawKeyNode ?? gltf.scene;
      if (rawKeyNode && rawKeyNode.parent) {
        rawKeyNode.removeFromParent();
        disposeObjectTree(gltf.scene, sharedTextures);
      }

      targetNode.position.set(0, 0, 0);
      targetNode.rotation.set(0, 0, 0);
      targetNode.scale.set(1, 1, 1);
      calibrateLoadedMaterials(targetNode, isSoftwareGl, 1.8, 0x8a5a14, 0.28);

      const sourceClip = gltf.animations?.[0];
      if (sourceClip) {
        const wingTracks = sourceClip.tracks.filter(
          (track) => !track.name.startsWith('group1.'),
        );
        if (wingTracks.length > 0) {
          const flapClip = new THREE.AnimationClip(
            'DaedalianKeyFlap',
            sourceClip.duration,
            wingTracks,
          );
          keyMixer = new THREE.AnimationMixer(targetNode);
          const action = keyMixer.clipAction(flapClip);
          action.setLoop(THREE.LoopRepeat, Infinity);
          action.timeScale = 1.15;
          action.play();
          keyMixer.update(0.01);
        }
      }

      targetNode.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(targetNode);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z) || 1;
      const scaleFactor = 0.92 / maxDim;

      const pivot = new THREE.Group();
      targetNode.scale.setScalar(scaleFactor);
      targetNode.position.copy(center).multiplyScalar(-scaleFactor);
      pivot.add(targetNode);
      pivot.rotation.set(0.22, Math.PI * 0.14, 0);
      keyHolder.add(pivot);
      keyPivot = pivot;
    },
    undefined,
    (err) => {
      console.error('[DaedalianKey GLTF Load Error]', err);
    },
  );

  // ============================================================================
  // INTERACTIVE & QUEST-3 PIGMAN VAULT UNLOCK STATE MACHINE
  // ============================================================================
  let pigReactionPulse = 0;
  let gateRattlePulse = 0;
  let keyCatchSpinPulse = 0;

  let unlockStage: KeyUnlockStage = 'patrol';
  let stageTimer = 0;
  let lockMechanismProgress = 0; // 0 = bolted, 1 = bolts retracted & wheels spun
  let doorSwingProgress = 0; // 0 = closed, 1 = swung open on hinge
  let prevQuest3Passed = false;
  let notifiedCatchKey = false;
  let notifiedKeyInsert = false;
  let notifiedGateOpened = false;

  let pigWaypointIdx = 0;
  let pigPauseTimer = 2.6;

  const keyGrabStartPos = new THREE.Vector3();
  const keyToLockStartPos = new THREE.Vector3();
  const pigStageStartPos = new THREE.Vector3();

  const turnPigToward = (targetX: number, targetZ: number, rate: number, rawDt: number) => {
    const dx = targetX - pigRoot.position.x;
    const dz = targetZ - pigRoot.position.z;
    if (Math.hypot(dx, dz) < 0.01) return;
    const desired = Math.atan2(dx, dz);
    let diff = desired - pigRoot.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    pigRoot.rotation.y += diff * Math.min(1, rawDt * rate);
  };

  const applyGateOpenVisuals = (
    mechT: number,
    swingT: number,
    rattle: number,
    elapsed: number,
  ) => {
    const m = smoothstep01(mechT);
    const s = smoothstep01(swingT);
    const jiggle = rattle > 0.01 ? Math.sin(elapsed * 32) * 0.045 * rattle : 0;

    if (gateParts) {
      // Slide locking bolts sideways out of the seam
      for (const bolt of gateParts.lockBolts) {
        bolt.obj.position.set(
          bolt.restPos.x + m * 24 + jiggle * 10,
          bolt.restPos.y,
          bolt.restPos.z,
        );
      }

      // Spin Goblin Vault circular lock wheels cleanly in place around their Z centers
      for (const gear of gateParts.gearSpinPivots) {
        gear.pivot.rotation.z = m * Math.PI * gear.speedMul + jiggle * 0.25;
      }

      // Swing BOTH left & right double vault doors outward on their side hinges!
      gateParts.leftDoorPivot.rotation.y =
        -s * (Math.PI * 0.54) + jiggle * 0.05;
      gateParts.rightDoorPivot.rotation.y =
        s * (Math.PI * 0.54) - jiggle * 0.05;
    }

    // Reveal the inner golden treasure vault & warm golden light as the safe opens
    const openGlow = s;
    treasureGroup.visible = openGlow > 0.03;
    if (treasureGroup.visible) {
      treasureLight.intensity =
        openGlow * (3.4 + Math.sin(elapsed * 3.1) * 0.42);
      if (treasureRelicCrown) {
        treasureRelicCrown.rotation.y = elapsed * 1.35;
        treasureRelicCrown.position.y =
          treasureChamberY + 0.06 + Math.sin(elapsed * 2.4) * 0.045;
      }
      for (const sp of treasureSparks) {
        const yCycle = ((elapsed * sp.speed + sp.phase) % 1.0) / 1.0;
        sp.mesh.position.set(
          sp.baseX + Math.sin(elapsed * 2.2 + sp.phase) * 0.05,
          Math.max(0.35, treasureChamberY - 0.38) + yCycle * 0.72,
          sp.baseZ + Math.cos(elapsed * 1.9 + sp.phase) * 0.04,
        );
        const sc = Math.sin(yCycle * Math.PI) * (0.65 + openGlow * 0.55);
        sp.mesh.scale.setScalar(Math.max(0.01, sc));
      }
    } else {
      treasureLight.intensity = 0;
    }

    portalDoorGlow.visible = openGlow > 0.04;
    portalDoorMat.opacity =
      openGlow * (0.34 + Math.sin(elapsed * 2.8) * 0.06);
    (portalHalo.material as THREE.SpriteMaterial).opacity =
      openGlow * (0.68 + Math.sin(elapsed * 3.5) * 0.1);
    const haloScale =
      1.75 + openGlow * 0.65 + Math.sin(elapsed * 2.2) * 0.1;
    portalHalo.scale.set(haloScale, haloScale, 1);
  };

  const computePatrolKeyPos = (elapsed: number, out: THREE.Vector3) => {
    // Graceful figure-8 flight directly beside & in front of the Goblin Gate
    const ox = -2.92 + Math.cos(elapsed * 1.05) * 0.52;
    const oy = 1.88 + Math.sin(elapsed * 2.1) * 0.2;
    const oz = -8.92 + Math.sin(elapsed * 1.05) * 0.26;
    out.set(ox, oy, oz);
  };

  const computePigHandHoldWorld = (
    out: THREE.Vector3,
    forwardOffset = 0.16,
    upOffset = 0.06,
  ) => {
    pigRoot.updateMatrixWorld(true);
    _vPigForward.set(0, 0, 1).applyQuaternion(pigRoot.quaternion).normalize();
    if (pigRightHandBone) {
      pigRightHandBone.getWorldPosition(out);
      out.addScaledVector(_vPigForward, forwardOffset);
      out.y += upOffset;
    } else {
      out.copy(pigRoot.position).addScaledVector(_vPigForward, 0.48);
      out.y += 0.92;
    }
  };

  const isCutsceneStage = () =>
    unlockStage === 'pig_fetch_key' ||
    unlockStage === 'pig_to_lock' ||
    unlockStage === 'pig_unlocking' ||
    unlockStage === 'door_opening' ||
    unlockStage === 'celebrate_linger';

  return {
    root,
    interactables: [gateHitbox, pigHitbox, keyHitbox],

    triggerPigmanReaction: () => {
      pigReactionPulse = 1.0;
    },

    triggerGateRattle: () => {
      gateRattlePulse = 1.0;
    },

    triggerKeyCatchSpin: () => {
      keyCatchSpinPulse = 1.0;
    },

    isUnlocked: () => unlockStage === 'open' || unlockStage === 'celebrate_linger',

    isCutsceneActive: () => isCutsceneStage(),

    update: ({
      elapsed,
      dt,
      rawDt,
      phase,
      paused,
      reducedMotion,
      quest3Passed,
      isPigmanSpeaking = false,
      callbacks,
    }: GoblinVaultUpdateInput) => {
      const visibleInScene = phase !== 'cafe_minsk';
      root.visible = visibleInScene;
      if (!visibleInScene) return;

      const animDt = paused ? 0 : reducedMotion ? dt * 0.55 : dt;
      const seqDt = paused ? 0 : reducedMotion ? rawDt * 2.1 : rawDt;

      // Advance skeletal mixers BEFORE applying procedural arm/hand lock-unlock offsets
      if (pigMixer && !paused) {
        pigMixer.update(animDt);
      }
      if (keyMixer && !paused) {
        keyMixer.update(animDt);
      }

      // Click impulses decay smoothly
      pigReactionPulse = Math.max(0, pigReactionPulse - rawDt * 1.65);
      gateRattlePulse = Math.max(0, gateRattlePulse - rawDt * 2.2);
      keyCatchSpinPulse = Math.max(0, keyCatchSpinPulse - rawDt * 1.45);

      // Compute world anchors for lock & Pigman standing positions
      _vLockWorld.copy(lockLocalCenter);
      gateRoot.localToWorld(_vLockWorld);
      _vPigLockStand.copy(pigLockStandLocal);
      gateRoot.localToWorld(_vPigLockStand);
      _vPigCelebrateStand.copy(pigCelebrateLocal);
      gateRoot.localToWorld(_vPigCelebrateStand);

      // Transition logic: when Quest 3 completes, Pigman grabs key and opens the safe!
      if (quest3Passed && !prevQuest3Passed) {
        if (phase === 'victory') {
          unlockStage = 'open';
          lockMechanismProgress = 1;
          doorSwingProgress = 1;
          notifiedCatchKey = true;
          notifiedKeyInsert = true;
          notifiedGateOpened = true;
        } else {
          unlockStage = 'pig_fetch_key';
          stageTimer = 0;
          notifiedCatchKey = false;
          notifiedKeyInsert = false;
          notifiedGateOpened = false;
          keyGrabStartPos.copy(keyRoot.position);
          if (keyGrabStartPos.lengthSq() < 0.01) {
            computePatrolKeyPos(elapsed, keyGrabStartPos);
          }
          pigStageStartPos.copy(pigRoot.position);
          callbacks?.onUnlockCutsceneStart?.();
        }
      } else if (!quest3Passed && prevQuest3Passed) {
        const wasCutscene = isCutsceneStage();
        unlockStage = 'patrol';
        stageTimer = 0;
        lockMechanismProgress = 0;
        doorSwingProgress = 0;
        notifiedCatchKey = false;
        notifiedKeyInsert = false;
        notifiedGateOpened = false;
        if (wasCutscene) {
          callbacks?.onUnlockCutsceneEnd?.();
        }
      }
      prevQuest3Passed = quest3Passed;

      let armReachWeight = 0;
      let armTwistAngle = 0;
      let leanForward = 0;
      let targetKeyScale = 1.0;

      // ========================================================================
      // SEQUENCE CHOREOGRAPHY: Pigman runs to key -> grabs in paw -> unlocks -> opens door
      // ========================================================================
      if (!paused) {
        if (unlockStage === 'pig_fetch_key') {
          stageTimer += seqDt;
          const dur = 0.85;
          const u = smoothstep01(stageTimer / dur);

          // Key dips toward an intercept point beside the safe where Pigman meets it
          keyRoot.position.lerpVectors(keyGrabStartPos, _vKeyInterceptWorld, u);
          keyRoot.position.y += Math.sin(u * Math.PI) * 0.18;
          keyRoot.rotation.set(0, 0.35 + u * Math.PI * 1.2, 0.12);

          // Pigman sprints up to the intercept spot
          switchPigAnim(pigActions.run ? 'run' : 'walk', 0.18);
          pigRoot.position.lerpVectors(
            pigStageStartPos,
            _vPigInterceptStand,
            u,
          );
          turnPigToward(_vKeyInterceptWorld.x, _vKeyInterceptWorld.z, 10, rawDt);
          armReachWeight = u * 0.65;

          if (stageTimer >= dur) {
            unlockStage = 'pig_to_lock';
            stageTimer = 0;
            pigStageStartPos.copy(pigRoot.position);
            if (!notifiedCatchKey) {
              notifiedCatchKey = true;
              callbacks?.onPigCatchKey?.();
              callbacks?.onSpawnSparkBurst?.(
                _vKeyInterceptWorld.x,
                _vKeyInterceptWorld.y,
                _vKeyInterceptWorld.z,
                0xfde047,
                true,
              );
            }
          }
        } else if (unlockStage === 'pig_to_lock') {
          stageTimer += seqDt;
          const dur = 0.85;
          const u = smoothstep01(stageTimer / dur);

          switchPigAnim(pigActions.run ? 'run' : 'walk', 0.18);
          pigRoot.position.lerpVectors(pigStageStartPos, _vPigLockStand, u);
          turnPigToward(_vLockWorld.x, _vLockWorld.z, 11, rawDt);

          armReachWeight = 0.75 + u * 0.25;
          leanForward = u * 0.1;
          targetKeyScale = 0.72;

          // Apply arm pose first so hand bone matrix reflects extended paw
          if (pigRightArmBone && armReachWeight > 0.01) {
            _eulerTmp.set(-0.62 * armReachWeight, 0, -0.18 * armReachWeight);
            _qArmOffset.setFromEuler(_eulerTmp);
            pigRightArmBone.quaternion.multiply(_qArmOffset);
          }
          if (pigRightForearmBone && armReachWeight > 0.01) {
            _eulerTmp.set(-0.48 * armReachWeight, 0, 0);
            _qArmOffset.setFromEuler(_eulerTmp);
            pigRightForearmBone.quaternion.multiply(_qArmOffset);
          }

          // Track key directly in Pigman's right paw!
          computePigHandHoldWorld(_vHandWorld, 0.17, 0.05);
          keyRoot.position.copy(_vHandWorld);
          keyRoot.rotation.set(0.35, pigRoot.rotation.y + 0.15, 0.15);

          if (stageTimer >= dur) {
            unlockStage = 'pig_unlocking';
            stageTimer = 0;
            keyToLockStartPos.copy(keyRoot.position);
          }
        } else if (unlockStage === 'pig_unlocking') {
          stageTimer += seqDt;
          const dur = 1.1;
          const u = Math.min(1, stageTimer / dur);

          switchPigAnim('idle', 0.2);
          pigRoot.position.lerp(_vPigLockStand, Math.min(1, rawDt * 8));
          turnPigToward(_vLockWorld.x, _vLockWorld.z, 12, rawDt);

          armReachWeight = 1.0;
          leanForward = 0.14;
          const insertPhase = smoothstep01(Math.min(1, u / 0.28));
          const turnPhase = u > 0.28 ? smoothstep01((u - 0.28) / 0.72) : 0;
          armTwistAngle = turnPhase * Math.PI * 1.2;
          targetKeyScale = THREE.MathUtils.lerp(0.72, 0.88, insertPhase);

          // Raise right arm upward toward the chest-height upper-left keyhole
          if (pigRightArmBone) {
            _eulerTmp.set(-1.12, 0.15, -0.18);
            _qArmOffset.setFromEuler(_eulerTmp);
            pigRightArmBone.quaternion.multiply(_qArmOffset);
          }
          if (pigRightForearmBone) {
            _eulerTmp.set(-0.62, armTwistAngle * 0.45, 0);
            _qArmOffset.setFromEuler(_eulerTmp);
            pigRightForearmBone.quaternion.multiply(_qArmOffset);
          }
          if (pigRightHandBone) {
            _eulerTmp.set(0, armTwistAngle * 0.55, 0);
            _qArmOffset.setFromEuler(_eulerTmp);
            pigRightHandBone.quaternion.multiply(_qArmOffset);
          }

          // Slide key from paw directly into lock keyhole, then rotate it to release bolts
          keyRoot.position.lerpVectors(keyToLockStartPos, _vLockWorld, insertPhase);
          keyRoot.rotation.set(0, GATE_ROT_Y, turnPhase * Math.PI * 2);

          if (u >= 0.28 && !notifiedKeyInsert) {
            notifiedKeyInsert = true;
            callbacks?.onKeyInsertInLock?.();
            callbacks?.onSpawnSparkBurst?.(
              _vLockWorld.x,
              _vLockWorld.y,
              _vLockWorld.z,
              0xfbbf24,
              true,
            );
          }

          lockMechanismProgress = turnPhase;

          if (stageTimer >= dur) {
            unlockStage = 'door_opening';
            stageTimer = 0;
            pigStageStartPos.copy(pigRoot.position);
            lockMechanismProgress = 1;
          }
        } else if (unlockStage === 'door_opening') {
          stageTimer += seqDt;
          const dur = 1.25;
          const u = Math.min(1, stageTimer / dur);
          const swingEase = smoothstep01(u);

          lockMechanismProgress = 1;
          doorSwingProgress = swingEase;

          // Pigman steps proudly aside to the left of the opening double doors and cheers!
          switchPigAnim(u < 0.55 && pigActions.walk ? 'walk' : 'idle', 0.22);
          pigRoot.position.lerpVectors(
            pigStageStartPos,
            _vPigCelebrateStand,
            smoothstep01(Math.min(1, u * 1.35)),
          );
          // Turn toward the sisters / camera with open chest & joy
          pigRoot.rotation.y = THREE.MathUtils.lerp(
            pigRoot.rotation.y,
            0.52,
            Math.min(1, rawDt * 5.5),
          );

          // Key lifts out of the lock triumphantly up above the opened safe arch
          _vTmp.set(
            GATE_WORLD_POS.x + Math.sin(elapsed * 1.4) * 0.16,
            2.95,
            GATE_WORLD_POS.z + 0.35,
          );
          keyRoot.position.lerpVectors(_vLockWorld, _vTmp, swingEase);
          keyRoot.position.y += Math.sin(swingEase * Math.PI) * 0.35;
          keyRoot.rotation.set(0, GATE_ROT_Y + swingEase * Math.PI * 1.5, 0);
          targetKeyScale = THREE.MathUtils.lerp(0.88, 1.0, swingEase);

          if (u >= 0.58 && !notifiedGateOpened) {
            notifiedGateOpened = true;
            pigReactionPulse = 1.0;
            callbacks?.onGateOpened?.();
            callbacks?.onSpawnSparkBurst?.(
              GATE_WORLD_POS.x,
              1.35,
              GATE_WORLD_POS.z + 0.25,
              0xfbbf24,
              true,
            );
            callbacks?.onSpawnSparkBurst?.(
              GATE_WORLD_POS.x + 0.25,
              1.65,
              GATE_WORLD_POS.z + 0.35,
              0x34d399,
              false,
            );
          }

          if (stageTimer >= dur) {
            unlockStage = 'celebrate_linger';
            stageTimer = 0;
            doorSwingProgress = 1;
          }
        } else if (unlockStage === 'celebrate_linger') {
          stageTimer += seqDt;
          const dur = 0.8;
          lockMechanismProgress = 1;
          doorSwingProgress = 1;

          switchPigAnim('idle', 0.25);
          pigRoot.rotation.y = THREE.MathUtils.lerp(
            pigRoot.rotation.y,
            PIGMAN_ROT_Y + Math.sin(elapsed * 3.4) * 0.12,
            Math.min(1, rawDt * 6),
          );

          keyRoot.position.set(
            GATE_WORLD_POS.x + Math.sin(elapsed * 1.4) * 0.22,
            2.95 + Math.cos(elapsed * 2.2) * 0.09,
            GATE_WORLD_POS.z + 0.35 + Math.sin(elapsed * 1.1) * 0.12,
          );
          keyRoot.rotation.set(
            0,
            GATE_ROT_Y + Math.sin(elapsed * 1.8) * 0.35,
            Math.cos(elapsed * 2.0) * 0.08,
          );

          if (stageTimer >= dur) {
            unlockStage = 'open';
            stageTimer = 0;
            callbacks?.onUnlockCutsceneEnd?.();
          }
        } else if (unlockStage === 'open') {
          lockMechanismProgress = THREE.MathUtils.damp(lockMechanismProgress, 1, 5, rawDt);
          doorSwingProgress = THREE.MathUtils.damp(doorSwingProgress, 1, 5, rawDt);

          // Normal patrol or expressive speech beside the open treasure vault
          const isActiveSpeechOrReaction =
            isPigmanSpeaking || pigReactionPulse > 0.08;
          if (!reducedMotion) {
            if (isActiveSpeechOrReaction) {
              switchPigAnim('idle', 0.25);
              pigRoot.rotation.y = THREE.MathUtils.lerp(
                pigRoot.rotation.y,
                PIGMAN_ROT_Y + Math.sin(elapsed * 2.8) * 0.14,
                Math.min(1, rawDt * 5.5),
              );
            } else if (pigPauseTimer > 0) {
              pigPauseTimer -= rawDt;
              switchPigAnim('idle', 0.35);
              pigRoot.rotation.y = THREE.MathUtils.lerp(
                pigRoot.rotation.y,
                PIGMAN_ROT_Y + Math.sin(elapsed * 0.85) * 0.24,
                Math.min(1, rawDt * 3.0),
              );
              if (pigPauseTimer <= 0) {
                pigWaypointIdx = (pigWaypointIdx + 1) % PIGMAN_PATROL_POINTS.length;
              }
            } else {
              const targetWp = PIGMAN_PATROL_POINTS[pigWaypointIdx];
              const dx = targetWp.x - pigRoot.position.x;
              const dz = targetWp.z - pigRoot.position.z;
              const dist = Math.hypot(dx, dz);
              if (dist < 0.05) {
                pigPauseTimer = 2.8 + (pigWaypointIdx % 2) * 1.4;
                switchPigAnim('idle', 0.35);
              } else {
                switchPigAnim('walk', 0.32);
                const step = Math.min(dist, 0.44 * rawDt);
                pigRoot.position.x += (dx / dist) * step;
                pigRoot.position.z += (dz / dist) * step;
                turnPigToward(targetWp.x, targetWp.z, 4.5, rawDt);
              }
            }
          }

          keyRoot.position.set(
            GATE_WORLD_POS.x + Math.sin(elapsed * 1.4) * 0.22,
            2.95 + Math.cos(elapsed * 2.2) * 0.09,
            GATE_WORLD_POS.z + 0.35 + Math.sin(elapsed * 1.1) * 0.12,
          );
          keyRoot.rotation.set(
            0,
            GATE_ROT_Y +
              Math.sin(elapsed * 1.8) * 0.35 +
              keyCatchSpinPulse * Math.PI * 2,
            Math.cos(elapsed * 2.0) * 0.08,
          );
        } else {
          // Default patrol: Pigman guards & Key orbits beside locked Goblin Safe
          lockMechanismProgress = THREE.MathUtils.damp(lockMechanismProgress, 0, 5, rawDt);
          doorSwingProgress = THREE.MathUtils.damp(doorSwingProgress, 0, 5, rawDt);

          const isActiveSpeechOrReaction =
            isPigmanSpeaking || pigReactionPulse > 0.08;
          if (!reducedMotion) {
            if (isActiveSpeechOrReaction) {
              switchPigAnim('idle', 0.25);
              pigRoot.rotation.y = THREE.MathUtils.lerp(
                pigRoot.rotation.y,
                PIGMAN_ROT_Y + Math.sin(elapsed * 2.8) * 0.14,
                Math.min(1, rawDt * 5.5),
              );
            } else if (pigPauseTimer > 0) {
              pigPauseTimer -= rawDt;
              switchPigAnim('idle', 0.35);
              pigRoot.rotation.y = THREE.MathUtils.lerp(
                pigRoot.rotation.y,
                PIGMAN_ROT_Y + Math.sin(elapsed * 0.85) * 0.24,
                Math.min(1, rawDt * 3.0),
              );
              if (pigPauseTimer <= 0) {
                pigWaypointIdx = (pigWaypointIdx + 1) % PIGMAN_PATROL_POINTS.length;
              }
            } else {
              const targetWp = PIGMAN_PATROL_POINTS[pigWaypointIdx];
              const dx = targetWp.x - pigRoot.position.x;
              const dz = targetWp.z - pigRoot.position.z;
              const dist = Math.hypot(dx, dz);
              if (dist < 0.05) {
                pigPauseTimer = 2.8 + (pigWaypointIdx % 2) * 1.4;
                switchPigAnim('idle', 0.35);
              } else {
                switchPigAnim('walk', 0.32);
                const step = Math.min(dist, 0.44 * rawDt);
                pigRoot.position.x += (dx / dist) * step;
                pigRoot.position.z += (dz / dist) * step;
                turnPigToward(targetWp.x, targetWp.z, 4.5, rawDt);
              }
            }
          }

          computePatrolKeyPos(elapsed, _vKeyWorld);
          keyRoot.position.copy(_vKeyWorld);
          keyRoot.rotation.set(
            0,
            Math.sin(elapsed * 1.6) * 0.45 +
              0.35 +
              keyCatchSpinPulse * Math.PI * 2,
            Math.cos(elapsed * 2.3) * 0.1,
          );
        }
      }

      // Expressive hop, lean, speech gestures & warm speaker aura
      const pigHop =
        pigReactionPulse > 0.01
          ? Math.sin(pigReactionPulse * Math.PI) * 0.16
          : isPigmanSpeaking
            ? Math.abs(Math.sin(elapsed * 7.2)) * 0.045
            : 0;
      pigBodyPivot.position.y = pigHop;
      pigBodyPivot.rotation.x = THREE.MathUtils.damp(
        pigBodyPivot.rotation.x,
        leanForward,
        9,
        rawDt,
      );
      pigBodyPivot.rotation.y =
        (isPigmanSpeaking
          ? Math.sin(elapsed * 4.4) * 0.14
          : Math.sin(elapsed * 0.7) * 0.04) +
        (pigReactionPulse > 0.01 ? Math.sin(pigReactionPulse * Math.PI * 2) * 0.24 : 0);
      pigBodyPivot.rotation.z = isPigmanSpeaking
        ? Math.cos(elapsed * 5.2) * 0.055
        : 0;

      pigSpeakAuraMat.opacity = THREE.MathUtils.damp(
        pigSpeakAuraMat.opacity,
        isPigmanSpeaking || unlockStage === 'door_opening'
          ? 0.48 + Math.sin(elapsed * 6.0) * 0.1
          : 0,
        6,
        rawDt,
      );
      const auraS = isPigmanSpeaking ? 2.0 + Math.sin(elapsed * 5.5) * 0.18 : 1.7;
      pigSpeakAura.scale.set(auraS, auraS, 1);

      keyRoot.scale.setScalar(
        THREE.MathUtils.damp(keyRoot.scale.x, targetKeyScale, 10, rawDt),
      );
      if (keyPivot) {
        keyPivot.position.y =
          unlockStage === 'pig_to_lock' || unlockStage === 'pig_unlocking'
            ? 0
            : Math.sin(elapsed * 6.5) * 0.03;
      }
      const auraPulse =
        (unlockStage === 'pig_unlocking' || unlockStage === 'door_opening'
          ? 1.62
          : 1.18) +
        Math.sin(elapsed * 3.6) * 0.14;
      keyAura.scale.set(auraPulse, auraPulse, auraPulse);

      applyGateOpenVisuals(
        lockMechanismProgress,
        doorSwingProgress,
        gateRattlePulse,
        elapsed,
      );
    },

    dispose: () => {
      disposed = true;
      if (pigMixer) {
        pigMixer.stopAllAction();
        pigMixer = null;
      }
      if (keyMixer) {
        keyMixer.stopAllAction();
        keyMixer = null;
      }
      disposeObjectTree(root, sharedTextures);
      scene.remove(root);
    },
  };
}
