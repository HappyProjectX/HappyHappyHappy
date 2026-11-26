import * as THREE from 'three';
import type { GamePhase } from '../game/rules';
import {
  getEligibleStoryEvents,
  pickNextStoryEvent,
  type StoryEventKind,
} from '../game/storyEvents';
import type { ProceduralTextureSet } from './textures';

export interface StoryActorsCallbacks {
  onEventSpawn?: (kind: StoryEventKind) => void;
  onSpawnSparkBurst?: (
    x: number,
    y: number,
    z: number,
    colorHex: number,
    isGold: boolean,
  ) => void;
}

export interface StoryActorsUpdateInput {
  elapsed: number;
  dt: number;
  phase: GamePhase;
  paused: boolean;
  reducedMotion: boolean;
  owlBody: THREE.Group;
  owlVisible: boolean;
  owlSpeaking?: boolean;
  callbacks?: StoryActorsCallbacks;
}

export interface StoryActorsOutput {
  candleMischief: number;
  portraitRattle: number;
  activeEvent: StoryEventKind | null;
}

export interface StoryActorsController {
  root: THREE.Group;
  interactables: THREE.Object3D[];
  triggerDobbyCatch: () => void;
  triggerSnitchCatch: () => void;
  triggerPeevesBanish: () => void;
  triggerOwlLetterOpen: () => void;
  getActiveEvent: () => StoryEventKind | null;
  update: (input: StoryActorsUpdateInput) => StoryActorsOutput;
  dispose: () => void;
}

// Pre-allocated scratch helpers (zero per-frame GC allocations)
const _vPrevPos = new THREE.Vector3();
const _vNextPos = new THREE.Vector3();
const _vTarget = new THREE.Vector3();

function smoothstep01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/**
 * 1. Composite multi-part Dobby the House-Elf holding the striped Sock of Freedom.
 * Grounded with feet at local y = 0.
 */
function buildDobbyRig(isSoftwareGl: boolean) {
  const root = new THREE.Group();
  root.visible = false;

  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xd2b49c,
    roughness: 0.72,
    metalness: 0.02,
  });
  const linenMat = new THREE.MeshStandardMaterial({
    color: 0xe6dcc8,
    roughness: 0.92,
    metalness: 0.02,
  });
  const cordMat = new THREE.MeshStandardMaterial({
    color: 0x78553a,
    roughness: 0.88,
  });
  const eyeWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.28,
  });
  const emeraldIrisMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x059669,
    emissiveIntensity: 0.65,
    roughness: 0.18,
  });
  const pupilMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.2,
  });
  const sockCrimsonMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    roughness: 0.82,
  });
  const sockGoldMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    roughness: 0.78,
  });

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Legs & bare feet grounded at y = 0
  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.085, 0.24, 0);
  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.085, 0.24, 0);

  for (const [legPivot, side] of [
    [leftLegPivot, -1],
    [rightLegPivot, 1],
  ] as const) {
    const calf = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.03, 0.22, 10),
      skinMat,
    );
    calf.position.y = -0.11;
    calf.castShadow = !isSoftwareGl;
    legPivot.add(calf);

    const foot = new THREE.Mesh(
      new THREE.BoxGeometry(0.068, 0.036, 0.135),
      skinMat,
    );
    foot.position.set(0, -0.222, 0.035);
    foot.rotation.y = side * 0.1;
    foot.castShadow = !isSoftwareGl;
    legPivot.add(foot);
    bodyPivot.add(legPivot);
  }

  // Ragged Pillowcase Tunic
  const tunic = new THREE.Mesh(
    new THREE.CylinderGeometry(0.115, 0.195, 0.42, 14),
    linenMat,
  );
  tunic.position.y = 0.43;
  tunic.castShadow = !isSoftwareGl;
  bodyPivot.add(tunic);

  // Rope belt sash
  const belt = new THREE.Mesh(
    new THREE.TorusGeometry(0.142, 0.018, 6, 16),
    cordMat,
  );
  belt.rotation.x = Math.PI / 2;
  belt.position.y = 0.41;
  bodyPivot.add(belt);

  // Head Group
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.72, 0.01);
  bodyPivot.add(headGroup);

  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.048, 0.056, 0.1, 10),
    skinMat,
  );
  neck.position.y = -0.065;
  headGroup.add(neck);

  const cranium = new THREE.Mesh(
    new THREE.SphereGeometry(0.145, 16, 14),
    skinMat,
  );
  cranium.scale.set(1.02, 0.96, 1.06);
  cranium.castShadow = !isSoftwareGl;
  headGroup.add(cranium);

  // Pointed house-elf nose
  const nose = new THREE.Mesh(
    new THREE.ConeGeometry(0.032, 0.125, 8),
    skinMat,
  );
  nose.rotation.x = Math.PI / 2 + 0.18;
  nose.position.set(0, -0.012, 0.16);
  headGroup.add(nose);

  // Expressive large emerald eyes
  for (const side of [-1, 1]) {
    const sclera = new THREE.Mesh(
      new THREE.SphereGeometry(0.04, 12, 10),
      eyeWhiteMat,
    );
    sclera.position.set(side * 0.056, 0.028, 0.115);
    headGroup.add(sclera);

    const iris = new THREE.Mesh(
      new THREE.SphereGeometry(0.027, 10, 10),
      emeraldIrisMat,
    );
    iris.position.set(side * 0.058, 0.028, 0.138);
    headGroup.add(iris);

    const pupil = new THREE.Mesh(
      new THREE.SphereGeometry(0.013, 8, 8),
      pupilMat,
    );
    pupil.position.set(side * 0.058, 0.028, 0.156);
    headGroup.add(pupil);
  }

  // Bat-like large pointed ears
  const earShape = new THREE.Shape();
  earShape.moveTo(0, 0.04);
  earShape.quadraticCurveTo(0.14, 0.08, 0.25, -0.02);
  earShape.quadraticCurveTo(0.14, -0.075, 0, -0.03);
  earShape.closePath();
  const earGeo = new THREE.ExtrudeGeometry(earShape, {
    depth: 0.016,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 1,
  });

  const leftEar = new THREE.Mesh(earGeo, skinMat);
  leftEar.position.set(-0.12, 0.025, -0.01);
  leftEar.scale.x = -1;
  leftEar.rotation.z = -0.18;
  leftEar.rotation.y = 0.22;
  headGroup.add(leftEar);

  const rightEar = new THREE.Mesh(earGeo, skinMat);
  rightEar.position.set(0.12, 0.025, -0.01);
  rightEar.rotation.z = 0.18;
  rightEar.rotation.y = -0.22;
  headGroup.add(rightEar);

  // Arms + Striped Sock of Freedom in right hand
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.145, 0.57, 0);
  const lArmMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.022, 0.23, 8),
    skinMat,
  );
  lArmMesh.position.y = -0.1;
  leftArmPivot.add(lArmMesh);
  bodyPivot.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.145, 0.57, 0);
  const rArmMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.022, 0.23, 8),
    skinMat,
  );
  rArmMesh.position.y = -0.1;
  rightArmPivot.add(rArmMesh);

  // Iconic striped Sock of Freedom held aloft in Dobby's hand!
  const sockGroup = new THREE.Group();
  sockGroup.position.set(0.02, -0.22, 0.06);
  sockGroup.rotation.z = -0.35;
  sockGroup.rotation.x = 0.3;

  const sockAnkle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.028, 0.13, 10),
    sockCrimsonMat,
  );
  sockGroup.add(sockAnkle);

  const sockStripe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.034, 0.034, 0.035, 10),
    sockGoldMat,
  );
  sockStripe.position.y = 0.025;
  sockGroup.add(sockStripe);

  const sockFoot = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.028, 0.065, 4, 8),
    sockCrimsonMat,
  );
  sockFoot.rotation.x = Math.PI / 2;
  sockFoot.position.set(0, -0.06, 0.045);
  sockGroup.add(sockFoot);

  rightArmPivot.add(sockGroup);
  bodyPivot.add(rightArmPivot);

  // Generous Layer-1 Hitbox
  const hitbox = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.32, 0.65, 4, 8),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitbox.position.y = 0.5;
  hitbox.layers.set(1);
  hitbox.userData = { type: 'dobby' };
  root.add(hitbox);

  return {
    root,
    bodyPivot,
    headGroup,
    leftLegPivot,
    rightLegPivot,
    leftArmPivot,
    rightArmPivot,
    leftEar,
    rightEar,
    hitbox,
  };
}

function disposeObjectTree(
  target: THREE.Object3D,
  sharedTexture?: THREE.Texture,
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
          if (tex && tex !== sharedTexture && !disposedTexs.has(tex)) {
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


/**
 * 3. Composite Peeves the Poltergeist in jester bell-cap juggling mischief orbs.
 */
function buildPeevesRig(glowHaloTex: THREE.Texture) {
  const root = new THREE.Group();
  root.visible = false;

  const ectoMat = new THREE.MeshStandardMaterial({
    color: 0xa855f7,
    emissive: 0x6d28d9,
    emissiveIntensity: 0.72,
    roughness: 0.22,
    metalness: 0.12,
    transparent: true,
    opacity: 0.88,
  });
  const velvetMat = new THREE.MeshStandardMaterial({
    color: 0x3b0764,
    emissive: 0x4c1d95,
    emissiveIntensity: 0.35,
    roughness: 0.68,
  });
  const goldBellMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xd97706,
    emissiveIntensity: 0.45,
    metalness: 0.85,
    roughness: 0.22,
  });
  const eyeGlowMat = new THREE.MeshBasicMaterial({ color: 0xbef264 });

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Swirling ectoplasm phantom tail
  const tail = new THREE.Mesh(
    new THREE.ConeGeometry(0.24, 0.78, 12),
    ectoMat,
  );
  tail.rotation.x = Math.PI;
  tail.position.y = -0.34;
  bodyGroup.add(tail);

  // Puffed poltergeist torso
  const torso = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 14, 12),
    velvetMat,
  );
  torso.scale.set(1.05, 1.15, 0.86);
  torso.position.y = 0.08;
  bodyGroup.add(torso);

  // Brass buttons
  for (let i = 0; i < 3; i++) {
    const btn = new THREE.Mesh(
      new THREE.SphereGeometry(0.025, 8, 8),
      goldBellMat,
    );
    btn.position.set(0, 0.17 - i * 0.085, 0.21);
    bodyGroup.add(btn);
  }

  // Head + Wicked Eyes + Grin
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 14, 12),
    ectoMat,
  );
  head.position.set(0, 0.42, 0.03);
  bodyGroup.add(head);

  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(
      new THREE.SphereGeometry(0.032, 8, 8),
      eyeGlowMat,
    );
    eye.position.set(side * 0.068, 0.44, 0.175);
    bodyGroup.add(eye);
  }

  // Wide mischievous grin crescent
  const grin = new THREE.Mesh(
    new THREE.TorusGeometry(0.068, 0.015, 6, 12, Math.PI),
    eyeGlowMat,
  );
  grin.rotation.x = Math.PI;
  grin.position.set(0, 0.37, 0.178);
  bodyGroup.add(grin);

  // Dual-horned Jester Bell Cap
  for (const side of [-1, 1]) {
    const horn = new THREE.Mesh(
      new THREE.ConeGeometry(0.075, 0.32, 8),
      velvetMat,
    );
    horn.position.set(side * 0.11, 0.64, 0.01);
    horn.rotation.z = side * -0.58;
    bodyGroup.add(horn);

    const bell = new THREE.Mesh(
      new THREE.SphereGeometry(0.038, 10, 8),
      goldBellMat,
    );
    bell.position.set(side * 0.21, 0.74, 0.01);
    bodyGroup.add(bell);
  }

  // Orbiting Mischief Sparks
  const orbsGroup = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    const orb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.055, 0),
      i % 2 === 0 ? goldBellMat : new THREE.MeshBasicMaterial({ color: 0x34d399 }),
    );
    orb.position.set(Math.cos(a) * 0.42, 0.2 + i * 0.08, Math.sin(a) * 0.42);
    orbsGroup.add(orb);
  }
  root.add(orbsGroup);

  const aura = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowHaloTex,
      color: 0xa855f7,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  aura.scale.set(1.8, 1.8, 1.8);
  aura.position.y = 0.22;
  root.add(aura);

  const hitbox = new THREE.Mesh(
    new THREE.SphereGeometry(0.62, 10, 8),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitbox.position.y = 0.25;
  hitbox.layers.set(1);
  hitbox.userData = { type: 'peeves' };
  root.add(hitbox);

  return { root, bodyGroup, orbsGroup, hitbox };
}

/**
 * 4. Crimson Wax-Sealed Hogwarts Envelope dropped by Flying Owl Mail.
 */
function buildOwlLetterRig(glowHaloTex: THREE.Texture) {
  const root = new THREE.Group();
  root.visible = false;

  const crimsonMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0x450a0a,
    emissiveIntensity: 0.32,
    roughness: 0.62,
    metalness: 0.08,
  });
  const trimGoldMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xd97706,
    emissiveIntensity: 0.42,
    metalness: 0.85,
    roughness: 0.22,
  });
  const waxSealMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0x991b1b,
    emissiveIntensity: 0.45,
    roughness: 0.35,
    metalness: 0.12,
  });

  const envelopeGroup = new THREE.Group();
  root.add(envelopeGroup);

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.36, 0.042),
    crimsonMat,
  );
  envelopeGroup.add(body);

  // Triangular wax flap border
  const flap = new THREE.Mesh(
    new THREE.ConeGeometry(0.27, 0.2, 4),
    trimGoldMat,
  );
  flap.rotation.y = Math.PI / 4;
  flap.rotation.x = Math.PI;
  flap.scale.set(1.4, 1.0, 0.16);
  flap.position.set(0, 0.08, 0.025);
  envelopeGroup.add(flap);

  // Raised Crimson Wax Seal + Gold Stamp
  const waxSeal = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.072, 0.024, 16),
    waxSealMat,
  );
  waxSeal.rotation.x = Math.PI / 2;
  waxSeal.position.set(0, -0.015, 0.035);
  envelopeGroup.add(waxSeal);

  const sealCrest = new THREE.Mesh(
    new THREE.TorusGeometry(0.042, 0.009, 6, 16),
    trimGoldMat,
  );
  sealCrest.position.set(0, -0.015, 0.048);
  envelopeGroup.add(sealCrest);

  const aura = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowHaloTex,
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.56,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  aura.scale.set(1.35, 1.35, 1.35);
  root.add(aura);

  const hitbox = new THREE.Mesh(
    new THREE.SphereGeometry(0.54, 10, 8),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitbox.layers.set(1);
  hitbox.userData = { type: 'owl_letter' };
  root.add(hitbox);

  return { root, envelopeGroup, aura, hitbox };
}

export function createStoryActorsController(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
): StoryActorsController {
  const root = new THREE.Group();
  scene.add(root);

  const dobby = buildDobbyRig(isSoftwareGl);
  const peeves = buildPeevesRig(textures.glowHalo);
  const owlLetter = buildOwlLetterRig(textures.glowHalo);

  root.add(dobby.root);
  root.add(peeves.root);
  root.add(owlLetter.root);

  const interactables: THREE.Object3D[] = [
    dobby.hitbox,
    peeves.hitbox,
    owlLetter.hitbox,
  ];

  // Curved path for Dobby sneaking through Room of Requirement -> Front Dais -> Astronomy Wing
  const dobbyPath = new THREE.CatmullRomCurve3([
    new THREE.Vector3(3.95, 0, -8.25),
    new THREE.Vector3(2.85, 0, -6.75),
    new THREE.Vector3(1.55, 0, -5.65),
    new THREE.Vector3(0.25, 0, -5.15),
    new THREE.Vector3(-1.35, 0, -5.45),
    new THREE.Vector3(-3.85, 0, -6.25),
  ]);

  let activeEvent: StoryEventKind | null = null;
  let lastEvent: StoryEventKind | null = null;
  let cycleIndex = 0;
  let cooldownTimer = 1.6;
  let eventAge = 0;
  let eventDuration = 12;

  // Sub-states inside an active event
  let dobbyBowingTimer = 0;
  let peevesBanishingTimer = 0;
  let owlLetterHovering = false;
  let owlLetterTimer = 0;
  let pendingSpawnNotify: StoryEventKind | null = null;

  const hideAll = () => {
    dobby.root.visible = false;
    peeves.root.visible = false;
    if (!owlLetterHovering) {
      owlLetter.root.visible = false;
    }
  };

  const finishActiveEvent = (nextCooldown = 5.5) => {
    activeEvent = null;
    eventAge = 0;
    dobbyBowingTimer = 0;
    peevesBanishingTimer = 0;
    hideAll();
    cooldownTimer = nextCooldown;
  };

  const resetOwlToPerch = (
    owlBody: THREE.Group,
    elapsed: number,
    owlSpeaking: boolean,
    reducedMotion: boolean,
  ) => {
    const motionAmp = reducedMotion ? 0.35 : 1.0;
    const speakBob = owlSpeaking
      ? Math.abs(Math.sin(elapsed * 5.2)) * 0.055 * motionAmp
      : Math.sin(elapsed * 2.2) * 0.02 * motionAmp;
    owlBody.position.set(0, 2.04 + speakBob, 0);

    if (owlSpeaking) {
      owlBody.rotation.set(
        Math.sin(elapsed * 6.0) * 0.055 * motionAmp,
        0.35 + Math.sin(elapsed * 3.4) * 0.24 * motionAmp,
        Math.cos(elapsed * 4.2) * 0.06 * motionAmp,
      );
    } else {
      owlBody.rotation.set(
        Math.sin(elapsed * 1.4) * 0.022 * motionAmp,
        0.35 +
          Math.sin(elapsed * 0.85) * 0.24 * motionAmp +
          Math.sin(elapsed * 2.1) * 0.04 * motionAmp,
        Math.sin(elapsed * 1.1) * 0.042 * motionAmp,
      );
    }

    const lWing = owlBody.getObjectByName('owlLeftWing');
    const rWing = owlBody.getObjectByName('owlRightWing');
    const stretchSlot = elapsed % 5.5;
    const idleFlutter =
      !owlSpeaking && stretchSlot < 0.72
        ? Math.sin((stretchSlot / 0.72) * Math.PI * 2) * 0.24 * motionAmp
        : 0;
    const wingWave = owlSpeaking
      ? (Math.sin(elapsed * 9.5) * 0.34 + 0.16) * motionAmp
      : idleFlutter;

    if (lWing) lWing.rotation.z = -0.08 - Math.max(0, wingWave);
    if (rWing) rWing.rotation.z = 0.08 + Math.max(0, wingWave);
  };

  return {
    root,
    interactables,
    getActiveEvent: () => activeEvent,

    triggerDobbyCatch: () => {
      if (activeEvent !== 'dobby' || dobbyBowingTimer > 0) return;
      dobbyBowingTimer = 2.4;
      dobby.root.getWorldPosition(_vPrevPos);
      pendingSpawnNotify = null;
      // Spark burst handled on update via world coords
    },

    triggerSnitchCatch: () => {
      if (activeEvent !== 'golden_snitch') return;
      finishActiveEvent(4.8);
    },

    triggerPeevesBanish: () => {
      if (activeEvent !== 'peeves' || peevesBanishingTimer > 0) return;
      peevesBanishingTimer = 0.95;
    },

    triggerOwlLetterOpen: () => {
      owlLetterHovering = false;
      owlLetterTimer = 0;
      owlLetter.root.visible = false;
      if (activeEvent === 'owl_letter') {
        finishActiveEvent(4.8);
      }
    },

    update: ({
      elapsed,
      dt,
      phase,
      paused,
      reducedMotion,
      owlBody,
      owlVisible,
      owlSpeaking = false,
      callbacks,
    }: StoryActorsUpdateInput): StoryActorsOutput => {
      let candleMischief = 0;
      let portraitRattle = 0;

      const eligible = getEligibleStoryEvents(phase);
      if (eligible.length === 0) {
        if (activeEvent) {
          owlLetterHovering = false;
          finishActiveEvent(4.0);
        }
        if (owlVisible) {
          resetOwlToPerch(owlBody, elapsed, owlSpeaking, reducedMotion);
        }
        return { candleMischief: 0, portraitRattle: 0, activeEvent: null };
      }

      // If active event is no longer allowed in new phase, conclude gently
      if (activeEvent && !eligible.includes(activeEvent)) {
        if (activeEvent === 'owl_letter') {
          owlLetterHovering = false;
        }
        finishActiveEvent(4.0);
      }

      if (!paused) {
        // Schedule next plot cameo when idle
        if (!activeEvent) {
          cooldownTimer -= dt;
          if (cooldownTimer <= 0) {
            const candidate = pickNextStoryEvent(phase, lastEvent, cycleIndex);
            const next =
              candidate === 'golden_snitch'
                ? eligible.find((ev) => ev !== 'golden_snitch') ?? null
                : candidate;
            cycleIndex++;
            if (next) {
              activeEvent = next;
              lastEvent = next;
              eventAge = 0;
              dobbyBowingTimer = 0;
              peevesBanishingTimer = 0;
              pendingSpawnNotify = next;
              if (next === 'dobby') {
                eventDuration = 12.5;
                dobby.root.visible = true;
              } else if (next === 'peeves') {
                eventDuration = 13.5;
                peeves.root.visible = true;
              } else if (next === 'owl_letter') {
                eventDuration = 6.2; // Flight duration; letter itself stays hovering!
                owlLetterHovering = false;
              }
            } else {
              cooldownTimer = 4.2;
            }
          }
        } else {
          eventAge += dt;
        }

        if (pendingSpawnNotify) {
          const spawned = pendingSpawnNotify;
          pendingSpawnNotify = null;
          callbacks?.onEventSpawn?.(spawned);
        }

        // Handle hovering Crimson Letter independent lifespan after Hedwig drops it
        if (owlLetterHovering) {
          owlLetterTimer += dt;
          owlLetter.root.visible = true;
          owlLetter.root.position.set(
            -1.08,
            1.96 + Math.sin(elapsed * 2.1) * 0.08,
            -5.95,
          );
          owlLetter.envelopeGroup.rotation.y = Math.sin(elapsed * 1.1) * 0.24;
          owlLetter.envelopeGroup.rotation.z = Math.cos(elapsed * 1.4) * 0.08;
          const auraPulse = 1.25 + Math.sin(elapsed * 3.4) * 0.18;
          owlLetter.aura.scale.set(auraPulse, auraPulse, auraPulse);
          if (owlLetterTimer > 18.0) {
            owlLetterHovering = false;
            owlLetter.root.visible = false;
          }
        }
      }

      // ----------------------------------------------------------------------
      // Animate Active Cameo Event
      // ----------------------------------------------------------------------
      if (activeEvent === 'dobby') {
        dobby.root.visible = true;

        if (dobbyBowingTimer > 0) {
          if (!paused) {
            const prevTimer = dobbyBowingTimer;
            dobbyBowingTimer -= dt;
            // Spawn Dobby's finger-snap burst at the moment he bows
            if (prevTimer >= 2.38 && dobbyBowingTimer < 2.38) {
              callbacks?.onSpawnSparkBurst?.(
                dobby.root.position.x,
                dobby.root.position.y + 0.72,
                dobby.root.position.z,
                0xfbbf24,
                true,
              );
            }
          }
          // Face camera warmly & bow deeply holding Sock of Freedom!
          dobby.bodyPivot.rotation.x = THREE.MathUtils.damp(
            dobby.bodyPivot.rotation.x,
            dobbyBowingTimer > 0.7 ? 0.52 : 0,
            8,
            dt,
          );
          dobby.rightArmPivot.rotation.x = -1.45;
          dobby.rightArmPivot.rotation.z = 0.25;
          dobby.leftArmPivot.rotation.x = 0.22;
          dobby.leftLegPivot.rotation.x = 0;
          dobby.rightLegPivot.rotation.x = 0;
          dobby.headGroup.rotation.y = Math.sin(elapsed * 5.0) * 0.18;

          if (dobbyBowingTimer <= 0 && !paused) {
            finishActiveEvent(5.2);
          }
        } else {
          const u = Math.min(1, eventAge / eventDuration);
          // Slight excited pause near the Potions Cauldron around u = 0.36..0.50
          let pathU = u;
          let walkingSpeed = 1.0;
          if (u > 0.34 && u < 0.5) {
            pathU = 0.34 + (u - 0.34) * 0.25;
            walkingSpeed = 0.2;
          } else if (u >= 0.5) {
            pathU = 0.38 + ((u - 0.5) / 0.5) * 0.62;
          }
          dobbyPath.getPointAt(Math.min(1, pathU), _vPrevPos);
          dobbyPath.getPointAt(Math.min(1, pathU + 0.015), _vNextPos);

          dobby.root.position.copy(_vPrevPos);
          const hop = Math.abs(Math.sin(elapsed * 8.5 * walkingSpeed)) * 0.055;
          dobby.bodyPivot.position.y = reducedMotion ? 0 : hop;
          dobby.bodyPivot.rotation.x = THREE.MathUtils.damp(
            dobby.bodyPivot.rotation.x,
            0.08,
            6,
            dt,
          );

          // Look along travel direction or peek mischievously at Sorting Hat while paused
          if (walkingSpeed < 0.5) {
            _vTarget.set(0, 0, -7.2);
            dobby.root.lookAt(_vTarget);
          } else if (_vNextPos.distanceToSquared(_vPrevPos) > 0.0001) {
            dobby.root.lookAt(_vNextPos);
          }

          const stride = Math.sin(elapsed * 11.5) * 0.58 * walkingSpeed;
          dobby.leftLegPivot.rotation.x = stride;
          dobby.rightLegPivot.rotation.x = -stride;
          dobby.leftArmPivot.rotation.x = -stride * 0.7;
          dobby.rightArmPivot.rotation.x = -0.65 + stride * 0.35; // Holds sock forward!
          dobby.headGroup.rotation.y = Math.sin(elapsed * 3.1) * 0.32;
          dobby.leftEar.rotation.z = -0.18 + Math.sin(elapsed * 6.0) * 0.14;
          dobby.rightEar.rotation.z = 0.18 - Math.sin(elapsed * 6.0) * 0.14;

          if (u >= 1 && !paused) {
            finishActiveEvent(5.8);
          }
        }
      } else if (activeEvent === 'peeves') {
        peeves.root.visible = true;
        if (peevesBanishingTimer > 0) {
          if (!paused) {
            const prevBanish = peevesBanishingTimer;
            peevesBanishingTimer -= dt;
            if (prevBanish >= 0.92 && peevesBanishingTimer < 0.92) {
              callbacks?.onSpawnSparkBurst?.(
                peeves.root.position.x,
                peeves.root.position.y + 0.25,
                peeves.root.position.z,
                0xc084fc,
                false,
              );
              callbacks?.onSpawnSparkBurst?.(
                peeves.root.position.x,
                peeves.root.position.y + 0.35,
                peeves.root.position.z,
                0xfbbf24,
                true,
              );
            }
          }
          peeves.root.position.y += dt * 4.2;
          peeves.bodyGroup.rotation.y += dt * 16.0;
          const shrink = Math.max(0.01, peevesBanishingTimer / 0.95);
          peeves.root.scale.setScalar(shrink);

          if (peevesBanishingTimer <= 0 && !paused) {
            peeves.root.scale.setScalar(1);
            finishActiveEvent(6.2);
          }
        } else {
          const u = Math.min(1, eventAge / eventDuration);
          const envelope =
            u < 0.12
              ? smoothstep01(u / 0.12)
              : u > 0.88
                ? smoothstep01((1 - u) / 0.12)
                : 1.0;

          // Float cheekily around Sir Phineas's Portrait & Floating Candles!
          const px = 2.45 + Math.sin(elapsed * 2.1) * 0.88;
          const py = 2.95 + Math.cos(elapsed * 3.1) * 0.34;
          const pz = -6.75 + Math.sin(elapsed * 1.6) * 0.65;
          peeves.root.position.set(px, py, pz);
          peeves.root.scale.setScalar(Math.max(0.05, envelope));
          peeves.bodyGroup.rotation.y = Math.sin(elapsed * 2.8) * 0.45 - 0.35;
          peeves.bodyGroup.rotation.z = Math.cos(elapsed * 3.5) * 0.16;
          peeves.orbsGroup.rotation.y = elapsed * 4.5;
          peeves.orbsGroup.rotation.x = Math.sin(elapsed * 2.2) * 0.4;

          candleMischief = envelope;
          portraitRattle = envelope;

          if (u >= 1 && !paused) {
            peeves.root.scale.setScalar(1);
            finishActiveEvent(5.8);
          }
        }
      } else if (activeEvent === 'owl_letter') {
        // Hedwig lifts off perch (-2.55, 0, -5.85), flies dome loop, drops crimson letter at (-1.08, 1.96, -5.95), lands!
        const u = Math.min(1, eventAge / eventDuration);
        if (owlVisible) {
          // Local coords relative to owlRoot at (-2.55, 0, -5.85)
          // Drop point in local space is (1.47, 2.22, -0.1)
          const flightArc = Math.sin(u * Math.PI);
          const lx = Math.sin(u * Math.PI * 1.05) * 2.65;
          const ly =
            2.04 +
            flightArc * 2.15 +
            Math.sin(u * Math.PI * 2.0) * 0.35;
          const lz = -Math.sin(u * Math.PI * 1.4) * 1.65;

          owlBody.position.set(lx, ly, lz);
          owlBody.rotation.y = 0.35 + Math.sin(u * Math.PI * 2) * 1.1;
          owlBody.rotation.z = -Math.cos(u * Math.PI * 2) * 0.28 * flightArc;
          owlBody.rotation.x = flightArc * 0.16;

          const lWing = owlBody.getObjectByName('owlLeftWing');
          const rWing = owlBody.getObjectByName('owlRightWing');
          const wingFlap = Math.sin(elapsed * 13.5) * 0.62 * flightArc;
          if (lWing) lWing.rotation.z = -0.08 - wingFlap;
          if (rWing) rWing.rotation.z = 0.08 + wingFlap;
        }

        if (u >= 0.48 && !owlLetterHovering && !paused) {
          owlLetterHovering = true;
          owlLetterTimer = 0;
          owlLetter.root.visible = true;
          callbacks?.onSpawnSparkBurst?.(-1.08, 2.02, -5.95, 0xfbbf24, true);
        }

        if (u >= 1 && !paused) {
          if (owlVisible) {
            resetOwlToPerch(owlBody, elapsed, owlSpeaking, reducedMotion);
          }
          finishActiveEvent(5.6);
        }
      } else {
        // Default serene Hedwig perched idle
        if (owlVisible) {
          resetOwlToPerch(owlBody, elapsed, owlSpeaking, reducedMotion);
        }
      }

      return {
        candleMischief,
        portraitRattle,
        activeEvent,
      };
    },

    dispose: () => {
      disposeObjectTree(root, textures.glowHalo);
      scene.remove(root);
    },
  };
}
