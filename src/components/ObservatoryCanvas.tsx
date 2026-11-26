import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { POTION_PALETTES } from '../game/chapter2Data';
import type { QuestState } from '../game/rules';
import type { StoryEventKind } from '../game/storyEvents';
import { buildObservatoryWorld, type ObservatoryWorld } from '../scene/models';
import { createSnowLayer } from '../scene/snowLayer';
import {
  createStardustLayer,
  normalizeDeviceTiltParallax,
  normalizePointerParallax,
} from '../scene/stardustLayer';
import { createProceduralTextures } from '../scene/textures';

type InteractiveType =
  | 'sorting_hat'
  | 'talking_portrait'
  | 'potions_cauldron'
  | 'dobby'
  | 'golden_snitch'
  | 'peeves'
  | 'owl_letter'
  | 'pigman_guard'
  | 'goblin_gate'
  | null;

interface ObservatoryCanvasProps {
  questState: QuestState;
  isHatSpeaking: boolean;
  isPortraitSpeaking: boolean;
  isPigmanSpeaking?: boolean;
  isOwlSpeaking?: boolean;
  lightweightCameraMode: boolean;
  onFireworkLaunch: () => void;
  onClickSortingHat: () => void;
  onClickTalkingPortrait: () => void;
  onClickCauldron: () => void;
  onStoryEventSpawned?: (kind: StoryEventKind) => void;
  onCatchDobby?: () => void;
  onCatchSnitch?: () => void;
  onBanishPeeves?: () => void;
  onOpenOwlLetter?: () => void;
  onClickPigmanGuard?: () => void;
  onClickGoblinGate?: (unlocked: boolean) => void;
  onGoblinCatchKey?: () => void;
  onGoblinGateUnlocked?: () => void;
  onGoblinVaultOpened?: () => void;
  onGoblinCutsceneChange?: (active: boolean) => void;
}

interface FireworkBurst {
  points: THREE.Points;
  velocities: Float32Array;
  life: number;
  maxLife: number;
}

function createWarmGlowTexture(
  size: number,
  innerCore: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 1, half, half, half - 1);
  grad.addColorStop(0, 'rgba(255, 252, 236, 1.0)');
  grad.addColorStop(innerCore, 'rgba(253, 224, 144, 0.78)');
  grad.addColorStop(0.56, 'rgba(230, 184, 92, 0.24)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const ObservatoryCanvas: React.FC<ObservatoryCanvasProps> = ({
  questState,
  isHatSpeaking,
  isPortraitSpeaking,
  isPigmanSpeaking = false,
  isOwlSpeaking = false,
  lightweightCameraMode,
  onFireworkLaunch,
  onClickSortingHat,
  onClickTalkingPortrait,
  onClickCauldron,
  onStoryEventSpawned,
  onCatchDobby,
  onCatchSnitch,
  onBanishPeeves,
  onOpenOwlLetter,
  onClickPigmanGuard,
  onClickGoblinGate,
  onGoblinCatchKey,
  onGoblinGateUnlocked,
  onGoblinVaultOpened,
  onGoblinCutsceneChange,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [sceneReady, setSceneReady] = useState(false);
  const [sceneMountKey, setSceneMountKey] = useState(0);

  const stateRef = useRef<QuestState>(questState);
  stateRef.current = questState;

  const isHatSpeakingRef = useRef(isHatSpeaking);
  isHatSpeakingRef.current = isHatSpeaking;

  const isPortraitSpeakingRef = useRef(isPortraitSpeaking);
  isPortraitSpeakingRef.current = isPortraitSpeaking;

  const isPigmanSpeakingRef = useRef(isPigmanSpeaking);
  isPigmanSpeakingRef.current = isPigmanSpeaking;

  const isOwlSpeakingRef = useRef(isOwlSpeaking);
  isOwlSpeakingRef.current = isOwlSpeaking;

  const lightweightCameraModeRef = useRef(lightweightCameraMode);
  lightweightCameraModeRef.current = lightweightCameraMode;

  const callbackRef = useRef({
    onFireworkLaunch,
    onClickSortingHat,
    onClickTalkingPortrait,
    onClickCauldron,
    onStoryEventSpawned,
    onCatchDobby,
    onCatchSnitch,
    onBanishPeeves,
    onOpenOwlLetter,
    onClickPigmanGuard,
    onClickGoblinGate,
    onGoblinCatchKey,
    onGoblinGateUnlocked,
    onGoblinVaultOpened,
    onGoblinCutsceneChange,
  });
  callbackRef.current = {
    onFireworkLaunch,
    onClickSortingHat,
    onClickTalkingPortrait,
    onClickCauldron,
    onStoryEventSpawned,
    onCatchDobby,
    onCatchSnitch,
    onBanishPeeves,
    onOpenOwlLetter,
    onClickPigmanGuard,
    onClickGoblinGate,
    onGoblinCatchKey,
    onGoblinGateUnlocked,
    onGoblinVaultOpened,
    onGoblinCutsceneChange,
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    setSceneReady(false);

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: false,
          powerPreference: 'default',
        });
      } catch {
        setContextLost(true);
        return;
      }
    }

    const gl = renderer.getContext();
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = debugInfo
      ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || '')
      : '';
    const isSoftwareGl =
      /SwiftShader|llvmpipe|softpipe|Software Rasterizer|Basic Render|ANGLE \(.*SwiftShader/i.test(
        rendererStr,
      );

    const resolvePixelRatio = () => {
      if (lightweightCameraModeRef.current || isSoftwareGl) {
        return Math.min(window.devicePixelRatio || 1, 1.0);
      }
      return Math.min(window.devicePixelRatio || 1, 1.5);
    };

    const initW = Math.max(container.clientWidth || window.innerWidth || 1, 1);
    const initH = Math.max(
      container.clientHeight || window.innerHeight || 1,
      1,
    );
    let currentPixelRatio = resolvePixelRatio();
    renderer.setPixelRatio(currentPixelRatio);
    renderer.setSize(initW, initH);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener(
      'webglcontextrestored',
      handleContextRestored,
    );

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050b18);
    scene.fog = new THREE.FogExp2(0x050b18, 0.0145);

    let envTarget: THREE.WebGLRenderTarget | null = null;
    try {
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
      scene.environment = envTarget.texture;
      roomEnv.dispose();
      pmremGenerator.dispose();
    } catch {
      envTarget = null;
    }

    const camera = new THREE.PerspectiveCamera(48, initW / initH, 0.1, 100);
    camera.position.set(0.05, 2.48, -1.45);

    // Cinematic chiaroscuro lighting: cool lunar moonlight + warm Hogwarts library candlelight
    const hemiLight = new THREE.HemisphereLight(0x8be2ff, 0x091022, 0.94);
    scene.add(hemiLight);

    const moonKeyLight = new THREE.DirectionalLight(0xdceeff, 1.42);
    moonKeyLight.position.set(11, 15, -14);
    moonKeyLight.castShadow = !isSoftwareGl;
    moonKeyLight.shadow.mapSize.set(1024, 1024);
    moonKeyLight.shadow.camera.near = 2;
    moonKeyLight.shadow.camera.far = 42;
    moonKeyLight.shadow.camera.left = -13;
    moonKeyLight.shadow.camera.right = 13;
    moonKeyLight.shadow.camera.top = 13;
    moonKeyLight.shadow.camera.bottom = -13;
    moonKeyLight.shadow.bias = -0.0005;
    scene.add(moonKeyLight);

    const warmRimLight = new THREE.DirectionalLight(0xffd28a, 1.12);
    warmRimLight.position.set(3.5, 5.5, 4.5);
    scene.add(warmRimLight);

    // Dual adaptive PointLights (lean PBR shader loop: central hero key + right-wing cauldron glow)
    const portalLight = new THREE.PointLight(0xffcf86, 2.6, 15, 1.45);
    portalLight.position.set(-0.85, 3.05, -5.35);
    scene.add(portalLight);

    const cauldronGlowLight = new THREE.PointLight(0x34d399, 2.05, 9.5, 1.5);
    cauldronGlowLight.position.set(2.42, 2.25, -6.15);
    scene.add(cauldronGlowLight);

    const maxAnisotropy = Math.min(
      renderer.capabilities.getMaxAnisotropy(),
      isSoftwareGl ? 2 : 8,
    );
    const textures = createProceduralTextures(maxAnisotropy);
    const warmSparkTexture = createWarmGlowTexture(64, 0.28);
    const volumetricHaloTexture = createWarmGlowTexture(128, 0.2);

    const world: ObservatoryWorld = buildObservatoryWorld(
      scene,
      textures,
      isSoftwareGl,
    );

    // Layer 1: Cool Astral Stardust Motes
    const moteCount = isSoftwareGl ? 48 : 96;
    const motePos = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      motePos[i * 3] = (Math.sin(i * 7.3) * 0.5 + (i % 5) * 0.1 - 0.2) * 16;
      motePos[i * 3 + 1] = 0.6 + ((i * 1.7) % 8.5);
      motePos[i * 3 + 2] = -12 + ((i * 2.9) % 16);
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    const moteMat = new THREE.PointsMaterial({
      size: 0.085,
      map: textures.glowHalo,
      color: 0xa5f3fc,
      transparent: true,
      opacity: 0.46,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const motes = new THREE.Points(moteGeo, moteMat);
    scene.add(motes);

    // Interactive 'Звёздная пыль' ShaderMaterial Layer (cursor + device tilt responsive)
    const stardust = createStardustLayer(scene, isSoftwareGl);

    // Winter Snowfall ShaderMaterial Layer (gently falls until puzzle is assembled)
    const snowLayer = createSnowLayer(scene, isSoftwareGl);

    // Layer 2: Rising Warm Golden Sparks (pre-allocated arrays, zero per-frame GC)
    const sparkCount = isSoftwareGl ? 36 : 84;
    const sparkPos = new Float32Array(sparkCount * 3);
    const sparkBaseX = new Float32Array(sparkCount);
    const sparkBaseZ = new Float32Array(sparkCount);
    const sparkSpeed = new Float32Array(sparkCount);
    const sparkPhase = new Float32Array(sparkCount);
    for (let i = 0; i < sparkCount; i++) {
      const angle = (i * 2.39996) % (Math.PI * 2);
      const radius = 1.6 + ((i * 1.37) % 7.2);
      const bx = Math.cos(angle) * radius;
      const bz = -7.1 + Math.sin(angle) * radius * 0.72;
      sparkBaseX[i] = bx;
      sparkBaseZ[i] = bz;
      sparkSpeed[i] = 0.24 + (i % 7) * 0.055;
      sparkPhase[i] = i * 0.83;

      sparkPos[i * 3] = bx;
      sparkPos[i * 3 + 1] = 0.35 + ((i * 1.13) % 8.4);
      sparkPos[i * 3 + 2] = bz;
    }
    const sparkGeo = new THREE.BufferGeometry();
    const sparkPosAttr = new THREE.BufferAttribute(sparkPos, 3);
    sparkGeo.setAttribute('position', sparkPosAttr);
    const sparkMat = new THREE.PointsMaterial({
      size: 0.145,
      map: warmSparkTexture,
      color: 0xffd782,
      transparent: true,
      opacity: 0.68,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const goldenSparks = new THREE.Points(sparkGeo, sparkMat);
    scene.add(goldenSparks);

    // Volumetric Additive Hero Halo Sprite behind Sorting Hat / Armillary / Patronus
    const heroHaloMat = new THREE.SpriteMaterial({
      map: volumetricHaloTexture,
      color: 0xf5c156,
      transparent: true,
      opacity: 0.26,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const heroHalo = new THREE.Sprite(heroHaloMat);
    heroHalo.position.set(0, 1.9, -8.05);
    heroHalo.scale.set(6.2, 6.2, 1);
    scene.add(heroHalo);

    // Secondary Cool Patronus Rim Halo behind Armillary / Patronus
    const astralHaloMat = new THREE.SpriteMaterial({
      map: textures.glowHalo,
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const astralHalo = new THREE.Sprite(astralHaloMat);
    astralHalo.position.set(0, 2.95, -8.25);
    astralHalo.scale.set(7.4, 7.4, 1);
    scene.add(astralHalo);

    const bursts: FireworkBurst[] = [];
    const spawnFirework = (
      x: number,
      y: number,
      z: number,
      tintHex: number,
      isGoldTone = false,
    ) => {
      const count = isSoftwareGl || lightweightCameraModeRef.current ? 20 : 48;
      const pos = new Float32Array(count * 3);
      const vel = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        pos[i * 3] = x;
        pos[i * 3 + 1] = y;
        pos[i * 3 + 2] = z;
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const speed = 1.5 + Math.random() * 2.9;
        vel[i * 3] = Math.sin(phi) * Math.cos(theta) * speed;
        vel[i * 3 + 1] = Math.cos(phi) * speed * 0.85 + 0.85;
        vel[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * speed;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.PointsMaterial({
        size: isGoldTone ? 0.2 : 0.17,
        map: isGoldTone ? warmSparkTexture : textures.glowHalo,
        color: tintHex,
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const points = new THREE.Points(geo, mat);
      scene.add(points);
      bursts.push({ points, velocities: vel, life: 0, maxLife: 2.0 });
    };

    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointerNdc = new THREE.Vector2();

    let dragging = false;
    let lastPointerX = 0;
    let pointerDownX = 0;
    let pointerDownY = 0;
    let heroSpinOffset = 0;
    let hoveredType: InteractiveType = null;
    let hatSpeakPulse = 0;
    let portraitSpeakPulse = 0;
    let cauldronStirPulse = 0;
    let stageBurstBloom = 0;

    const isObjectEffectivelyVisible = (obj: THREE.Object3D): boolean => {
      let cur: THREE.Object3D | null = obj;
      while (cur) {
        if (!cur.visible) return false;
        cur = cur.parent;
      }
      return true;
    };

    const getHoveredInteractive = (
      clientX: number,
      clientY: number,
    ): InteractiveType => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(world.interactables, false);
      for (const hit of hits) {
        if (!isObjectEffectivelyVisible(hit.object)) continue;
        const t = hit.object.userData?.type;
        if (
          t === 'sorting_hat' ||
          t === 'talking_portrait' ||
          t === 'potions_cauldron' ||
          t === 'dobby' ||
          t === 'golden_snitch' ||
          t === 'peeves' ||
          t === 'owl_letter' ||
          t === 'pigman_guard' ||
          t === 'goblin_gate'
        ) {
          return t;
        }
      }
      return null;
    };

    let parallaxInputX = 0;
    let parallaxInputY = 0;
    let prevTiltX = 0;
    let prevTiltY = 0;
    let swirlTargetX = 0;
    let swirlTargetY = 0;
    let lastTiltAt = 0;

    const handlePointerDown = (e: PointerEvent) => {
      dragging = true;
      lastPointerX = e.clientX;
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
    };

    const handlePointerMove = (e: PointerEvent) => {
      const s = stateRef.current;
      const isInteractivePhase = !s.paused;

      if (typeof window !== 'undefined') {
        const nextNorm = normalizePointerParallax(
          e.clientX,
          e.clientY,
          window.innerWidth,
          window.innerHeight,
        );
        const dxNorm = nextNorm.x - parallaxInputX;
        const dyNorm = nextNorm.y - parallaxInputY;
        parallaxInputX = nextNorm.x;
        parallaxInputY = nextNorm.y;
        swirlTargetX = Math.max(-1.4, Math.min(1.4, swirlTargetX + dxNorm * 2.2));
        swirlTargetY = Math.max(-1.4, Math.min(1.4, swirlTargetY + dyNorm * 2.2));
      }

      if (dragging) {
        const dx = e.clientX - lastPointerX;
        lastPointerX = e.clientX;
        heroSpinOffset += dx * 0.012;
        renderer.domElement.style.cursor = 'grabbing';
        return;
      }

      if (isInteractivePhase) {
        hoveredType = getHoveredInteractive(e.clientX, e.clientY);
        renderer.domElement.style.cursor = hoveredType ? 'pointer' : 'grab';
      } else {
        hoveredType = null;
        renderer.domElement.style.cursor = 'default';
      }
    };

    const handlePointerLeave = () => {
      // Gently relax pointer offset back to center when cursor exits window
      if (performance.now() - lastTiltAt > 1200) {
        parallaxInputX = 0;
        parallaxInputY = 0;
      }
    };

    const handleDeviceOrientation = (e: DeviceOrientationEvent) => {
      const tilt = normalizeDeviceTiltParallax(e.gamma, e.beta);
      if (!tilt) return;
      const dxTilt = tilt.x - prevTiltX;
      const dyTilt = tilt.y - prevTiltY;
      prevTiltX = tilt.x;
      prevTiltY = tilt.y;
      lastTiltAt = performance.now();
      parallaxInputX = tilt.x;
      parallaxInputY = tilt.y;
      swirlTargetX = Math.max(-1.4, Math.min(1.4, swirlTargetX + dxTilt * 1.9));
      swirlTargetY = Math.max(-1.4, Math.min(1.4, swirlTargetY + dyTilt * 1.9));
    };

    const handlePointerUp = (e: PointerEvent) => {
      const moved = Math.hypot(
        e.clientX - pointerDownX,
        e.clientY - pointerDownY,
      );
      dragging = false;

      const s = stateRef.current;
      const phase = s.phase;

      if (moved < 8 && !s.paused) {
        const hitType = getHoveredInteractive(e.clientX, e.clientY);
        if (hitType === 'sorting_hat') {
          hatSpeakPulse = 1.0;
          callbackRef.current.onClickSortingHat();
        } else if (hitType === 'talking_portrait') {
          portraitSpeakPulse = 1.0;
          callbackRef.current.onClickTalkingPortrait();
        } else if (hitType === 'potions_cauldron') {
          cauldronStirPulse = 1.0;
          const nextIdx =
            (s.potionPaletteIndex + 1) % POTION_PALETTES.length;
          const nextPalette = POTION_PALETTES[nextIdx] ?? POTION_PALETTES[0];
          spawnFirework(
            2.42,
            1.96,
            -6.15,
            nextPalette.glowHex,
            nextPalette.id === 'gold',
          );
          stageBurstBloom = Math.max(stageBurstBloom, 0.55);
          callbackRef.current.onClickCauldron();
        } else if (hitType === 'dobby') {
          stageBurstBloom = Math.max(stageBurstBloom, 0.48);
          world.storyActors.triggerDobbyCatch();
          callbackRef.current.onCatchDobby?.();
        } else if (hitType === 'golden_snitch') {
          const hitObj = world.interactables.find(
            (o) => o.userData?.type === 'golden_snitch',
          );
          if (hitObj) {
            hitObj.getWorldPosition(dummy.position);
            spawnFirework(
              dummy.position.x,
              dummy.position.y,
              dummy.position.z,
              0xfacc15,
              true,
            );
            spawnFirework(
              dummy.position.x,
              dummy.position.y + 0.18,
              dummy.position.z,
              0xfff3cf,
              true,
            );
          }
          stageBurstBloom = 0.85;
          world.goblinVault.triggerKeyCatchSpin();
          callbackRef.current.onCatchSnitch?.();
        } else if (hitType === 'pigman_guard') {
          const hitObj = world.interactables.find(
            (o) => o.userData?.type === 'pigman_guard',
          );
          if (hitObj) {
            hitObj.getWorldPosition(dummy.position);
            spawnFirework(
              dummy.position.x,
              dummy.position.y + 0.55,
              dummy.position.z,
              0xfbbf24,
              true,
            );
          }
          world.goblinVault.triggerPigmanReaction();
          callbackRef.current.onClickPigmanGuard?.();
        } else if (hitType === 'goblin_gate') {
          const hitObj = world.interactables.find(
            (o) => o.userData?.type === 'goblin_gate',
          );
          if (hitObj) {
            hitObj.getWorldPosition(dummy.position);
            spawnFirework(
              dummy.position.x,
              dummy.position.y,
              dummy.position.z + 0.25,
              world.goblinVault.isUnlocked() ? 0x34d399 : 0xfbbf24,
              !world.goblinVault.isUnlocked(),
            );
          }
          world.goblinVault.triggerGateRattle();
          callbackRef.current.onClickGoblinGate?.(
            world.goblinVault.isUnlocked(),
          );
        } else if (hitType === 'peeves') {
          stageBurstBloom = 0.7;
          world.storyActors.triggerPeevesBanish();
          callbackRef.current.onBanishPeeves?.();
        } else if (hitType === 'owl_letter') {
          const hitObj = world.interactables.find(
            (o) => o.userData?.type === 'owl_letter',
          );
          if (hitObj) {
            hitObj.getWorldPosition(dummy.position);
            spawnFirework(
              dummy.position.x,
              dummy.position.y,
              dummy.position.z,
              0xef4444,
              false,
            );
            spawnFirework(
              dummy.position.x,
              dummy.position.y + 0.14,
              dummy.position.z,
              0xfbbf24,
              true,
            );
          }
          stageBurstBloom = Math.max(stageBurstBloom, 0.55);
          world.storyActors.triggerOwlLetterOpen();
          callbackRef.current.onOpenOwlLetter?.();
        } else if (phase === 'victory') {
          const colors = [0x7dd3fc, 0xfff3cf, 0xfbbf24, 0x34d399];
          const color = colors[Math.floor(Math.random() * colors.length)];
          spawnFirework(
            (Math.random() - 0.5) * 4.5,
            4.2 + Math.random() * 1.8,
            -7.2 + (Math.random() - 0.5) * 1.5,
            color,
            color === 0xfbbf24 || color === 0xfff3cf,
          );
          stageBurstBloom = 0.65;
          callbackRef.current.onFireworkLaunch();
        }
      }

      renderer.domElement.style.cursor = hoveredType ? 'pointer' : 'default';
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', handlePointerUp);
    document.addEventListener('pointerleave', handlePointerLeave);
    window.addEventListener('deviceorientation', handleDeviceOrientation, {
      passive: true,
    });

    const handleResize = () => {
      if (!container || disposed) return;
      const w = Math.max(container.clientWidth || window.innerWidth || 1, 1);
      const h = Math.max(container.clientHeight || window.innerHeight || 1, 1);
      const pr = resolvePixelRatio();
      currentPixelRatio = pr;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(pr);
      renderer.setSize(w, h);
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
    };
    window.addEventListener('resize', handleResize);
    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => handleResize());
      resizeObserver.observe(container);
    }

    const dummy = new THREE.Object3D();
    const camTargetPos = new THREE.Vector3(0.05, 2.48, -1.45);
    const camTargetLook = new THREE.Vector3(0.32, 1.25, -7.2);
    const currentLookAt = new THREE.Vector3(0.32, 1.25, -7.2);
    const _targetHaloColor = new THREE.Color(0xf5c156);
    const _targetCauldronLightColor = new THREE.Color(0x34d399);
    const storyCallbacks = {
      onEventSpawn: (kind: StoryEventKind) => {
        callbackRef.current.onStoryEventSpawned?.(kind);
      },
      onSpawnSparkBurst: (
        x: number,
        y: number,
        z: number,
        colorHex: number,
        isGold: boolean,
      ) => {
        spawnFirework(x, y, z, colorHex, isGold);
      },
    };

    let vaultCutsceneActive = false;

    const goblinVaultCallbacks = {
      onUnlockCutsceneStart: () => {
        vaultCutsceneActive = true;
        callbackRef.current.onGoblinCutsceneChange?.(true);
      },
      onPigCatchKey: () => {
        stageBurstBloom = Math.max(stageBurstBloom, 0.52);
        callbackRef.current.onGoblinCatchKey?.();
      },
      onKeyInsertInLock: () => {
        stageBurstBloom = Math.max(stageBurstBloom, 0.72);
        callbackRef.current.onGoblinGateUnlocked?.();
      },
      onGateOpened: () => {
        stageBurstBloom = 1.0;
        callbackRef.current.onGoblinVaultOpened?.();
      },
      onUnlockCutsceneEnd: () => {
        vaultCutsceneActive = false;
        callbackRef.current.onGoblinCutsceneChange?.(false);
      },
      onSpawnSparkBurst: (
        x: number,
        y: number,
        z: number,
        colorHex: number,
        isGold: boolean,
      ) => {
        spawnFirework(x, y, z, colorHex, isGold);
      },
    };

    let lastTime = performance.now();
    let elapsed = 0;
    let victoryBurstTimer = 0;
    let prevPhase = stateRef.current.phase;
    let prevCompletedCount =
      Number(stateRef.current.cache1Verified) +
      Number(stateRef.current.cache2Verified) +
      Number(stateRef.current.puzzleVerified);
    let rafId = 0;
    let timerId = 0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      if (disposed || (typeof document !== 'undefined' && document.hidden)) {
        return;
      }
      if (lightweightCameraModeRef.current) {
        // Gentle low-GPU cadence while active device camera / Vision decode runs
        timerId = window.setTimeout(cb, 260);
        return;
      }
      if (isSoftwareGl) {
        const gl2 = renderer.getContext() as WebGL2RenderingContext;
        if (typeof gl2.fenceSync === 'function') {
          const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl2.flush();
          const poll = () => {
            if (disposed) {
              if (sync) gl2.deleteSync(sync);
              return;
            }
            const status = sync
              ? gl2.getSyncParameter(sync, gl2.SYNC_STATUS)
              : gl2.SIGNALED;
            if (status === gl2.UNSIGNALED) {
              timerId = window.setTimeout(poll, 5);
            } else {
              if (sync) gl2.deleteSync(sync);
              timerId = window.setTimeout(cb, vaultCutsceneActive ? 16 : 80);
            }
          };
          timerId = window.setTimeout(poll, 5);
        } else {
          timerId = window.setTimeout(cb, vaultCutsceneActive ? 16 : 90);
        }
      } else {
        rafId = window.requestAnimationFrame(cb);
      }
    };

    const tick = () => {
      if (disposed) return;
      if (firstFramePainted && typeof document !== 'undefined' && document.hidden) {
        return;
      }

      const now = performance.now();
      const maxStep = vaultCutsceneActive ? (isSoftwareGl ? 0.65 : 0.2) : 0.08;
      const rawDt = Math.min((now - lastTime) / 1000, maxStep);
      const dt = prefersReducedMotion ? rawDt * 0.25 : rawDt;
      lastTime = now;

      const s = stateRef.current;
      const pr = resolvePixelRatio();
      if (pr !== currentPixelRatio) {
        currentPixelRatio = pr;
        renderer.setPixelRatio(pr);
      }

      if (!s.paused) {
        elapsed += dt;
      }

      // Celebratory golden spark wave whenever a stage is newly completed
      const completedCount =
        Number(s.cache1Verified) +
        Number(s.cache2Verified) +
        Number(s.puzzleVerified);
      if (completedCount > prevCompletedCount) {
        spawnFirework(0, 2.85, -6.9, 0xfbbf24, true);
        spawnFirework(-1.45, 3.25, -7.1, 0xfff3cf, true);
        spawnFirework(2.15, 3.1, -6.7, 0x7dd3fc, false);
        stageBurstBloom = 1.0;
      }
      prevCompletedCount = completedCount;
      stageBurstBloom = Math.max(0, stageBurstBloom - rawDt * 0.68);

      for (let i = 0; i < world.auroraMeshes.length; i++) {
        const mesh = world.auroraMeshes[i];
        mesh.rotation.y += dt * (0.018 + i * 0.008);
        const mat = mesh.material as THREE.MeshBasicMaterial;
        mat.opacity = 0.56 + 0.16 * Math.sin(elapsed * 0.7 + i * 1.4);
      }

      for (let i = 0; i < world.starAnchors.length; i++) {
        const anchor = world.starAnchors[i];
        const twinkle =
          anchor.baseScale *
          (0.72 + 0.45 * Math.sin(elapsed * 2.1 + anchor.phase));
        dummy.position.set(anchor.x, anchor.y, anchor.z);
        dummy.scale.setScalar(twinkle);
        dummy.rotation.y = elapsed * 0.4 + anchor.phase;
        dummy.updateMatrix();
        world.starsInstanced.setMatrixAt(i, dummy.matrix);
      }
      world.starsInstanced.instanceMatrix.needsUpdate = true;
      motes.rotation.y = elapsed * 0.025;

      // Update floating golden sparks (zero allocations)
      if (!s.paused) {
        for (let i = 0; i < sparkCount; i++) {
          const i3 = i * 3;
          let y = sparkPos[i3 + 1] + sparkSpeed[i] * dt;
          if (y > 9.1) {
            y = 0.35;
          }
          const ph = sparkPhase[i];
          sparkPos[i3] = sparkBaseX[i] + Math.sin(elapsed * 0.75 + ph) * 0.32;
          sparkPos[i3 + 1] = y;
          sparkPos[i3 + 2] = sparkBaseZ[i] + Math.cos(elapsed * 0.62 + ph) * 0.24;
        }
        sparkPosAttr.needsUpdate = true;
      }

      const isCafe = s.phase === 'cafe_minsk';
      const isHatStage = s.phase === 'portal' || isCafe;
      const isVictory = s.phase === 'victory';
      const snowActive =
        s.config.winterSnow !== false &&
        !isCafe &&
        !isVictory &&
        !s.puzzleVerified;
      const hatSpeaking = isHatSpeakingRef.current;
      const portraitSpeaking = isPortraitSpeakingRef.current;
      const pigmanSpeaking = isPigmanSpeakingRef.current;
      const owlSpeaking = isOwlSpeakingRef.current;
      const anySpeaking =
        hatSpeaking || portraitSpeaking || pigmanSpeaking || owlSpeaking;
      const isHoveringHat = hoveredType === 'sorting_hat';
      const isHoveringPortrait = hoveredType === 'talking_portrait';

      sparkMat.opacity =
        (isVictory ? 0.82 : anySpeaking ? 0.78 : 0.62) +
        Math.sin(elapsed * 2.4) * 0.09;

      // Sorting Hat & velvet table remain proudly visible on EVERY stage (Room of Requirement complements, never replaces!)
      world.sortingHatRig.root.visible = true;
      world.velvetTableGroup.visible = true;
      world.armillaryRig.root.visible = !isHatStage;
      world.owlRig.root.visible = !isCafe;
      world.roomOfRequirement.root.visible = true;

      const isFox = s.config.patronusAnimal !== 'owl';
      world.patronusFoxRig.root.visible = isVictory && isFox;
      world.patronusOwlRig.root.visible = isVictory && !isFox;

      // ------------------------------------------------------------------------
      // 1. Animate Sorting Hat (always alive & interactive across all stages)
      // ------------------------------------------------------------------------
      hatSpeakPulse = Math.max(0, hatSpeakPulse - rawDt * 1.8);
      const hatFrostShiver =
        !prefersReducedMotion && snowActive && hatSpeaking
          ? Math.sin(elapsed * 32.0) * 0.022
          : 0;
      world.sortingHatRig.root.rotation.y =
        Math.sin(elapsed * 0.45) * 0.08 +
        heroSpinOffset * 0.45 +
        hatFrostShiver * 0.75;
      world.sortingHatRig.root.scale.setScalar(
        THREE.MathUtils.damp(
          world.sortingHatRig.root.scale.x,
          isVictory ? 0.88 : 1.0,
          4,
          rawDt,
        ),
      );

      if (hatSpeaking) {
        const syllableWave =
          Math.sin(elapsed * 12.4) * 0.23 +
          Math.sin(elapsed * 7.1) * 0.15 +
          Math.cos(elapsed * 17.3) * 0.06;
        const mouthTarget = 0.11 + Math.max(0, syllableWave + 0.09);
        world.sortingHatRig.jawGroup.rotation.x = THREE.MathUtils.damp(
          world.sortingHatRig.jawGroup.rotation.x,
          mouthTarget,
          19,
          rawDt,
        );
        world.sortingHatRig.jawGroup.rotation.z = THREE.MathUtils.damp(
          world.sortingHatRig.jawGroup.rotation.z,
          Math.sin(elapsed * 4.6) * 0.052,
          12,
          rawDt,
        );
        world.sortingHatRig.jawGroup.rotation.y = THREE.MathUtils.damp(
          world.sortingHatRig.jawGroup.rotation.y,
          Math.cos(elapsed * 3.7) * 0.042,
          12,
          rawDt,
        );
        world.sortingHatRig.browGroup.position.y = THREE.MathUtils.damp(
          world.sortingHatRig.browGroup.position.y,
          0.65 + Math.sin(elapsed * 4.5) * 0.026,
          12,
          rawDt,
        );
        world.sortingHatRig.browGroup.rotation.z = THREE.MathUtils.damp(
          world.sortingHatRig.browGroup.rotation.z,
          Math.sin(elapsed * 3.1) * 0.085,
          10,
          rawDt,
        );
        world.sortingHatRig.browGroup.rotation.x = THREE.MathUtils.damp(
          world.sortingHatRig.browGroup.rotation.x,
          Math.cos(elapsed * 4.2) * 0.065,
          10,
          rawDt,
        );
        world.sortingHatRig.tipPivot.rotation.z = THREE.MathUtils.damp(
          world.sortingHatRig.tipPivot.rotation.z,
          Math.sin(elapsed * 5.1 - 0.5) * 0.095 + hatFrostShiver * 1.4,
          10,
          rawDt,
        );
        world.sortingHatRig.tipPivot.rotation.x = THREE.MathUtils.damp(
          world.sortingHatRig.tipPivot.rotation.x,
          Math.cos(elapsed * 4.3 - 0.4) * 0.075,
          10,
          rawDt,
        );
        world.sortingHatRig.hatPivot.rotation.x = THREE.MathUtils.damp(
          world.sortingHatRig.hatPivot.rotation.x,
          Math.sin(elapsed * 3.8) * 0.055,
          10,
          rawDt,
        );
        world.sortingHatRig.hatPivot.rotation.z = THREE.MathUtils.damp(
          world.sortingHatRig.hatPivot.rotation.z,
          Math.cos(elapsed * 2.9) * 0.045 + hatFrostShiver,
          9,
          rawDt,
        );
      } else {
        world.sortingHatRig.jawGroup.rotation.x = THREE.MathUtils.damp(
          world.sortingHatRig.jawGroup.rotation.x,
          0.018 +
            (isHoveringHat ? 0.032 : 0) +
            Math.sin(elapsed * 1.4) * 0.012 +
            hatSpeakPulse * 0.14,
          7,
          rawDt,
        );
        world.sortingHatRig.jawGroup.rotation.z = THREE.MathUtils.damp(
          world.sortingHatRig.jawGroup.rotation.z,
          isHoveringHat ? 0.035 : Math.sin(elapsed * 0.85) * 0.012,
          7,
          rawDt,
        );
        world.sortingHatRig.jawGroup.rotation.y = THREE.MathUtils.damp(
          world.sortingHatRig.jawGroup.rotation.y,
          0,
          7,
          rawDt,
        );
        world.sortingHatRig.browGroup.position.y = THREE.MathUtils.damp(
          world.sortingHatRig.browGroup.position.y,
          0.65 + (isHoveringHat ? 0.024 : 0) + Math.sin(elapsed * 1.3) * 0.008,
          7,
          rawDt,
        );
        world.sortingHatRig.browGroup.rotation.z = THREE.MathUtils.damp(
          world.sortingHatRig.browGroup.rotation.z,
          isHoveringHat ? 0.06 : Math.sin(elapsed * 0.9) * 0.025,
          6,
          rawDt,
        );
        world.sortingHatRig.browGroup.rotation.x = THREE.MathUtils.damp(
          world.sortingHatRig.browGroup.rotation.x,
          isHoveringHat ? -0.05 : Math.cos(elapsed * 1.1) * 0.015,
          6,
          rawDt,
        );
        world.sortingHatRig.tipPivot.rotation.z = THREE.MathUtils.damp(
          world.sortingHatRig.tipPivot.rotation.z,
          Math.sin(elapsed * 1.3) * 0.038 + hatSpeakPulse * 0.13,
          6,
          rawDt,
        );
        world.sortingHatRig.tipPivot.rotation.x = THREE.MathUtils.damp(
          world.sortingHatRig.tipPivot.rotation.x,
          Math.cos(elapsed * 1.05) * 0.026 - hatSpeakPulse * 0.08,
          6,
          rawDt,
        );
        world.sortingHatRig.hatPivot.rotation.x = THREE.MathUtils.damp(
          world.sortingHatRig.hatPivot.rotation.x,
          (isHoveringHat ? -0.048 : 0) + hatSpeakPulse * 0.08,
          7,
          rawDt,
        );
        world.sortingHatRig.hatPivot.rotation.z = THREE.MathUtils.damp(
          world.sortingHatRig.hatPivot.rotation.z,
          isHoveringHat ? -0.03 : Math.sin(elapsed * 0.65) * 0.016,
          6,
          rawDt,
        );
      }

      // Central hero key modulation handled cleanly via portalLight below

      // ------------------------------------------------------------------------
      // 2. Animate Room of Requirement (Talking Portrait + Potions Cauldron + Candles)
      // ------------------------------------------------------------------------
      const palette =
        POTION_PALETTES[s.potionPaletteIndex % POTION_PALETTES.length] ??
        POTION_PALETTES[0];
      cauldronStirPulse = Math.max(0, cauldronStirPulse - rawDt * 0.9);
      portraitSpeakPulse = Math.max(0, portraitSpeakPulse - rawDt * 1.5);

      const { talkingPortrait, cauldron, floatingCandles } =
        world.roomOfRequirement;

      cauldron.updatePotionShader(
        elapsed,
        palette.primaryHex,
        palette.secondaryHex,
        palette.glowHex,
        cauldronStirPulse,
      );

      _targetCauldronLightColor.setHex(palette.glowHex);
      cauldronGlowLight.color.lerp(_targetCauldronLightColor, 0.12);
      cauldronGlowLight.intensity =
        1.68 + cauldronStirPulse * 1.5 + Math.sin(elapsed * 4.4) * 0.16;

      cauldron.emberMat.emissiveIntensity =
        1.32 + Math.sin(elapsed * 7.6) * 0.22 + cauldronStirPulse * 0.65;

      const glowScale =
        1.85 + cauldronStirPulse * 0.45 + Math.sin(elapsed * 2.4) * 0.12;
      cauldron.glowHalo.scale.set(glowScale, glowScale, glowScale);

      const stardustActivity =
        (isVictory ? 1.38 : anySpeaking ? 1.24 : 1.0) +
        stageBurstBloom * 0.35;
      const swirlDecay = Math.exp(-rawDt * 4.5);
      swirlTargetX *= swirlDecay;
      swirlTargetY *= swirlDecay;
      stardust.update({
        elapsed,
        dt: rawDt,
        pixelRatio: currentPixelRatio,
        paused: s.paused,
        inputX: prefersReducedMotion ? 0 : parallaxInputX,
        inputY: prefersReducedMotion ? 0 : parallaxInputY,
        swirlX: prefersReducedMotion ? 0 : swirlTargetX,
        swirlY: prefersReducedMotion ? 0 : swirlTargetY,
        activity: stardustActivity,
        accentHex: palette.glowHex,
      });

      snowLayer.update({
        elapsed,
        dt: rawDt,
        pixelRatio: currentPixelRatio,
        paused: s.paused,
        active: snowActive,
        windX: parallaxInputX,
        reducedMotion: Boolean(prefersReducedMotion),
      });

      for (let b = 0; b < cauldron.bubbles.length; b++) {
        const bubble = cauldron.bubbles[b];
        const yCycle = ((elapsed * bubble.speed + bubble.phase) % 0.72) / 0.72;
        const spiralA = bubble.baseAngle + elapsed * 0.55 + yCycle * 1.1;
        bubble.mesh.position.set(
          Math.cos(spiralA) * bubble.radius * (1 - yCycle * 0.25),
          1.62 + yCycle * 0.66,
          Math.sin(spiralA) * bubble.radius * (1 - yCycle * 0.25),
        );
        const popScale =
          yCycle > 0.82
            ? (1 - (yCycle - 0.82) / 0.18) * 0.95
            : 0.45 + yCycle * 0.6;
        bubble.mesh.scale.setScalar(
          popScale * (1 + cauldronStirPulse * 0.35),
        );
      }

      // Animate interactive 3D Hogwarts plot events (Dobby, Peeves, Owl Post)
      const storyOut = world.storyActors.update({
        elapsed,
        dt,
        phase: s.phase,
        paused: s.paused,
        reducedMotion: Boolean(prefersReducedMotion),
        owlBody: world.owlRig.owlBody,
        owlVisible: !isCafe,
        owlSpeaking,
        callbacks: storyCallbacks,
      });

      // Animate Goblin Vault Gate, Standing Pigman Guard & Orbiting Daedalian Key
      world.goblinVault.update({
        elapsed,
        dt,
        rawDt,
        phase: s.phase,
        paused: s.paused,
        reducedMotion: Boolean(prefersReducedMotion),
        quest3Passed: s.puzzleVerified || isVictory,
        isPigmanSpeaking: pigmanSpeaking,
        callbacks: goblinVaultCallbacks,
      });

      // Portrait blinking & lively wizard speech (+ Peeves frame rattle mischief!)
      const blinkSlot = elapsed % 4.3;
      const blinkScaleY =
        blinkSlot < 0.16
          ? 0.08 + Math.sin((blinkSlot / 0.16) * Math.PI) * 0.96
          : 0.08;
      talkingPortrait.leftEyeLid.scale.y = blinkScaleY;
      talkingPortrait.rightEyeLid.scale.y = blinkScaleY;

      const isPortraitActiveSpeech =
        portraitSpeaking || portraitSpeakPulse > 0.05;
      talkingPortrait.portraitPivot.rotation.y = THREE.MathUtils.damp(
        talkingPortrait.portraitPivot.rotation.y,
        (isPortraitActiveSpeech
          ? Math.sin(elapsed * 3.1) * 0.09
          : Math.sin(elapsed * 0.55) * 0.035) +
          (isHoveringPortrait ? -0.05 : 0),
        7,
        rawDt,
      );
      talkingPortrait.portraitPivot.rotation.z = THREE.MathUtils.damp(
        talkingPortrait.portraitPivot.rotation.z,
        storyOut.portraitRattle * Math.sin(elapsed * 18.0) * 0.085,
        14,
        rawDt,
      );
      talkingPortrait.portraitPivot.rotation.x = THREE.MathUtils.damp(
        talkingPortrait.portraitPivot.rotation.x,
        isPortraitActiveSpeech
          ? Math.cos(elapsed * 2.6) * 0.045
          : isHoveringPortrait
            ? 0.04
            : 0,
        7,
        rawDt,
      );
      talkingPortrait.jawGroup.rotation.x = THREE.MathUtils.damp(
        talkingPortrait.jawGroup.rotation.x,
        isPortraitActiveSpeech
          ? Math.max(0, Math.sin(elapsed * 11.5) * 0.16 + 0.08) +
              portraitSpeakPulse * 0.08
          : storyOut.portraitRattle > 0.2
            ? Math.max(0, Math.sin(elapsed * 15.0) * 0.07)
            : 0,
        18,
        rawDt,
      );
      talkingPortrait.browGroup.position.y = THREE.MathUtils.damp(
        talkingPortrait.browGroup.position.y,
        0.27 +
          (isPortraitActiveSpeech
            ? Math.sin(elapsed * 4.8) * 0.022
            : storyOut.portraitRattle > 0.2
              ? -0.025
              : isHoveringPortrait
                ? 0.018
                : 0),
        10,
        rawDt,
      );
      (talkingPortrait.lampHalo.material as THREE.SpriteMaterial).opacity =
        (isPortraitActiveSpeech ? 0.5 : 0.34) + Math.sin(elapsed * 6.5) * 0.06;

      // Floating Beeswax Candles (+ Peeves playful dimming/flicker on first 3 candles)
      for (let c = 0; c < floatingCandles.length; c++) {
        const fc = floatingCandles[c];
        const peevesDim =
          c < 3 && storyOut.candleMischief > 0
            ? Math.max(
                0.22,
                1 -
                  storyOut.candleMischief *
                    (0.62 + 0.35 * Math.sin(elapsed * 21.0 + fc.phase)),
              )
            : 1.0;
        const swayOffset =
          c < 3 ? storyOut.candleMischief * Math.sin(elapsed * 9.5 + fc.phase) * 0.14 : 0;
        fc.group.position.y =
          fc.baseY + Math.sin(elapsed * 1.15 + fc.phase) * 0.09 + swayOffset;
        fc.flame.scale.y =
          (0.88 + Math.sin(elapsed * 11.2 + fc.phase) * 0.2) * peevesDim;
        (fc.halo.material as THREE.SpriteMaterial).opacity =
          (0.44 + Math.sin(elapsed * 8.4 + fc.phase) * 0.12) * peevesDim;
      }

      // ------------------------------------------------------------------------
      // 3. Astral Armillary Sphere + Owl + Patronus Finale
      // ------------------------------------------------------------------------
      if (!isHatStage) {
        const activation =
          s.phase === 'cache1'
            ? 0.55
            : s.phase === 'cache2'
              ? 0.8
              : s.phase === 'cache3'
                ? 1.05
                : 1.35;
        world.armillaryRig.setActivationLevel(activation);

        if (isVictory) {
          world.armillaryRig.root.scale.setScalar(
            THREE.MathUtils.damp(world.armillaryRig.root.scale.x, 0.54, 4, rawDt),
          );
          world.armillaryRig.root.position.y = THREE.MathUtils.damp(
            world.armillaryRig.root.position.y,
            2.58,
            4,
            rawDt,
          );
          world.armillaryRig.root.position.z = THREE.MathUtils.damp(
            world.armillaryRig.root.position.z,
            -8.2,
            4,
            rawDt,
          );
        } else {
          // Elevated above/behind the Sorting Hat like a celestial crown halo
          world.armillaryRig.root.scale.setScalar(
            THREE.MathUtils.damp(world.armillaryRig.root.scale.x, 0.68, 4, rawDt),
          );
          world.armillaryRig.root.position.y = THREE.MathUtils.damp(
            world.armillaryRig.root.position.y,
            3.52 + Math.sin(elapsed * 1.5) * 0.06,
            4,
            rawDt,
          );
          world.armillaryRig.root.position.z = THREE.MathUtils.damp(
            world.armillaryRig.root.position.z,
            -8.25,
            4,
            rawDt,
          );
        }

        world.armillaryRig.outerRing.rotation.y =
          elapsed * 0.28 + heroSpinOffset;
        world.armillaryRig.middleRing.rotation.x =
          Math.PI / 5 + elapsed * 0.42;
        world.armillaryRig.middleRing.rotation.z = elapsed * 0.22;
        world.armillaryRig.innerRing.rotation.y = -elapsed * 0.68;
        world.armillaryRig.coreCrystal.rotation.y = elapsed * 0.9;
        world.armillaryRig.coreCrystal.rotation.x =
          Math.sin(elapsed * 1.3) * 0.3;

        portalLight.color.setHex(isVictory ? 0x7dd3fc : 0x67e8f9);
        portalLight.intensity =
          (isVictory ? 3.2 : 2.35) + Math.sin(elapsed * 2.4) * 0.25;

        heroHalo.position.y = THREE.MathUtils.damp(
          heroHalo.position.y,
          1.9,
          4,
          rawDt,
        );
        const warmScale = (isVictory ? 5.8 : 6.1) + Math.sin(elapsed * 1.4) * 0.25;
        heroHalo.scale.set(warmScale, warmScale, 1);
        _targetHaloColor.setHex(0xe6b85c);
        heroHaloMat.color.lerp(_targetHaloColor, 0.08);
        heroHaloMat.opacity = THREE.MathUtils.damp(
          heroHaloMat.opacity,
          isVictory ? 0.22 : 0.22 + stageBurstBloom * 0.16,
          4,
          rawDt,
        );

        astralHalo.position.y = THREE.MathUtils.damp(
          astralHalo.position.y,
          isVictory ? 3.3 : 3.45,
          4,
          rawDt,
        );
        const iceScale = (isVictory ? 8.2 : 5.6) + Math.sin(elapsed * 1.8) * 0.32;
        astralHalo.scale.set(iceScale, iceScale, 1);
        astralHaloMat.opacity = THREE.MathUtils.damp(
          astralHaloMat.opacity,
          isVictory ? 0.36 : 0.18 + stageBurstBloom * 0.18,
          4,
          rawDt,
        );
      } else {
        portalLight.color.setHex(
          hatSpeaking && snowActive
            ? 0xbbe8ff
            : hatSpeaking
              ? 0xffd782
              : 0xffcf86,
        );
        portalLight.intensity =
          (hatSpeaking ? 3.1 : isHoveringHat ? 2.85 : 2.6) +
          Math.sin(elapsed * (hatSpeaking ? 7.5 : 2.2)) * 0.16;

        heroHalo.position.y = THREE.MathUtils.damp(heroHalo.position.y, 1.85, 4, rawDt);
        const haloScale =
          (hatSpeaking ? 6.8 : 5.9) + Math.sin(elapsed * (hatSpeaking ? 4.2 : 1.5)) * 0.28;
        heroHalo.scale.set(haloScale, haloScale, 1);
        _targetHaloColor.setHex(
          hatSpeaking && snowActive ? 0xbae6fd : 0xf5c156,
        );
        heroHaloMat.color.lerp(_targetHaloColor, 0.08);
        heroHaloMat.opacity = THREE.MathUtils.damp(
          heroHaloMat.opacity,
          hatSpeaking ? 0.36 : 0.25,
          5,
          rawDt,
        );
        astralHaloMat.opacity = THREE.MathUtils.damp(
          astralHaloMat.opacity,
          snowActive ? 0.16 : 0.04,
          4,
          rawDt,
        );
      }

      // Hedwig flight and idle perch motion are coordinated by world.storyActors.update()

      if (isVictory) {
        if (prevPhase !== 'victory') {
          spawnFirework(-1.85, 4.4, -7.2, 0x7dd3fc, false);
          spawnFirework(1.85, 4.7, -7.2, 0xfbbf24, true);
          spawnFirework(0, 5.1, -7.4, 0xfff3cf, true);
          stageBurstBloom = 1.0;
          victoryBurstTimer = 0;
        }
        victoryBurstTimer += dt;
        if (victoryBurstTimer > 2.6) {
          victoryBurstTimer = 0;
          const colors = [0x7dd3fc, 0xfff3cf, 0xfbbf24, 0x34d399];
          const c = colors[Math.floor(Math.random() * colors.length)];
          spawnFirework(
            (Math.random() - 0.5) * 4.2,
            4.1 + Math.random() * 1.4,
            -7.5,
            c,
            c === 0xfbbf24 || c === 0xfff3cf,
          );
        }

        const activeRig = isFox ? world.patronusFoxRig : world.patronusOwlRig;
        activeRig.root.position.y =
          (isFox ? 3.25 : 3.35) + Math.sin(elapsed * 1.9) * 0.16;
        activeRig.root.rotation.y =
          Math.sin(elapsed * 0.65) * 0.35 + heroSpinOffset;
        activeRig.orbitRingA.rotation.z = elapsed * 0.85;
        activeRig.orbitRingB.rotation.y = -elapsed * 0.65;
        activeRig.stardustPoints.rotation.y = elapsed * 0.55;
        activeRig.setGlowIntensity(0.76 + Math.sin(elapsed * 3.1) * 0.24);
        if (activeRig.tailGroup) {
          activeRig.tailGroup.rotation.y = Math.sin(elapsed * 3.6) * 0.22;
        }
        if (activeRig.leftWing && activeRig.rightWing) {
          const flap = Math.sin(elapsed * 4.0) * 0.26;
          activeRig.leftWing.rotation.z = -flap;
          activeRig.rightWing.rotation.z = flap;
        }
      }
      prevPhase = s.phase;

      for (let b = bursts.length - 1; b >= 0; b--) {
        const burst = bursts[b];
        burst.life += rawDt;
        const tNorm = burst.life / burst.maxLife;
        if (tNorm >= 1) {
          scene.remove(burst.points);
          burst.points.geometry.dispose();
          (burst.points.material as THREE.Material).dispose();
          bursts.splice(b, 1);
          continue;
        }
        const attr = burst.points.geometry.getAttribute(
          'position',
        ) as THREE.BufferAttribute;
        const arr = attr.array as Float32Array;
        for (let i = 0; i < arr.length; i += 3) {
          arr[i] += burst.velocities[i] * rawDt;
          arr[i + 1] += burst.velocities[i + 1] * rawDt;
          arr[i + 2] += burst.velocities[i + 2] * rawDt;
          burst.velocities[i + 1] -= 1.35 * rawDt;
        }
        attr.needsUpdate = true;
        (burst.points.material as THREE.PointsMaterial).opacity = Math.max(
          0,
          1 - tNorm,
        );
      }

      // Smooth damped camera choreography unifying Hat + Room of Requirement (+ 4-5s Goblin Safe close-up)
      if (vaultCutsceneActive && !isVictory && !isHatStage) {
        camTargetPos.set(-2.05 + Math.sin(elapsed * 0.45) * 0.05, 1.98, -6.35);
        camTargetLook.set(-3.25, 1.28, -9.85);
      } else if (isHatStage) {
        camTargetPos.set(Math.sin(elapsed * 0.22) * 0.18 + 0.05, 2.48, -1.45);
        camTargetLook.set(0.32, 1.25, -7.2);
      } else if (isVictory) {
        camTargetPos.set(Math.sin(elapsed * 0.35) * 0.36, 3.0, -1.6);
        camTargetLook.set(0.25, 2.35, -7.2);
      } else if (s.cameraFocus === 'room') {
        camTargetPos.set(1.38 + Math.sin(elapsed * 0.25) * 0.14, 2.42, -1.95);
        camTargetLook.set(2.38, 1.65, -7.15);
      } else {
        camTargetPos.set(0.18 + Math.sin(elapsed * 0.25) * 0.16, 2.52, -1.15);
        camTargetLook.set(0.55, 2.02, -7.15);
      }

      camera.position.x = THREE.MathUtils.damp(
        camera.position.x,
        camTargetPos.x,
        3.2,
        rawDt,
      );
      camera.position.y = THREE.MathUtils.damp(
        camera.position.y,
        camTargetPos.y,
        3.2,
        rawDt,
      );
      camera.position.z = THREE.MathUtils.damp(
        camera.position.z,
        camTargetPos.z,
        3.2,
        rawDt,
      );

      currentLookAt.x = THREE.MathUtils.damp(
        currentLookAt.x,
        camTargetLook.x,
        3.5,
        rawDt,
      );
      currentLookAt.y = THREE.MathUtils.damp(
        currentLookAt.y,
        camTargetLook.y,
        3.5,
        rawDt,
      );
      currentLookAt.z = THREE.MathUtils.damp(
        currentLookAt.z,
        camTargetLook.z,
        3.5,
        rawDt,
      );
      camera.lookAt(currentLookAt);

      renderer.render(scene, camera);
      if (!firstFramePainted) {
        firstFramePainted = true;
        setSceneReady(true);
        if (!isSoftwareGl) {
          warmTimerId = window.setTimeout(() => {
            if (disposed) return;
            try {
              if (typeof renderer.compileAsync === 'function') {
                void renderer.compileAsync(scene, camera).catch(() => {});
              } else {
                renderer.compile(scene, camera);
              }
            } catch {
              // Ignore background pre-warm failures cleanly
            }
          }, 220);
        }
      }
      afterDraw(tick);
    };

    const handleVisibilityChange = () => {
      if (typeof document === 'undefined') return;
      if (document.hidden) {
        window.cancelAnimationFrame(rafId);
        window.clearTimeout(timerId);
      } else if (!disposed) {
        lastTime = performance.now();
        afterDraw(tick);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    let firstFramePainted = false;
    let warmTimerId = 0;
    // Render Frame 1 immediately inside mount effect so the 3D scene appears without waiting for an extra rAF
    try {
      tick();
    } catch {
      setContextLost(true);
    }

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      window.clearTimeout(warmTimerId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('resize', handleResize);
      if (resizeObserver) {
        resizeObserver.disconnect();
      }
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      document.removeEventListener('pointerleave', handlePointerLeave);
      window.removeEventListener('deviceorientation', handleDeviceOrientation);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener(
        'webglcontextlost',
        handleContextLost,
      );
      renderer.domElement.removeEventListener(
        'webglcontextrestored',
        handleContextRestored,
      );

      for (const burst of bursts) {
        burst.points.geometry.dispose();
        (burst.points.material as THREE.Material).dispose();
      }
      stardust.dispose();
      snowLayer.dispose();
      moteGeo.dispose();
      moteMat.dispose();
      sparkGeo.dispose();
      sparkMat.dispose();
      heroHaloMat.dispose();
      astralHaloMat.dispose();
      warmSparkTexture.dispose();
      volumetricHaloTexture.dispose();
      if (envTarget) {
        envTarget.dispose();
      }
      world.dispose();
      textures.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [sceneMountKey]);

  return (
    <div
      className="relative h-full w-full overflow-hidden"
      style={{
        background:
          'radial-gradient(ellipse 82% 72% at 50% 42%, #0e1d42 0%, #060d22 58%, #030712 100%)',
      }}
    >
      <div ref={containerRef} className="absolute inset-0" />
      {!sceneReady && !contextLost && (
        <div
          aria-live="polite"
          className="pointer-events-none absolute inset-x-0 top-1/2 flex -translate-y-1/2 flex-col items-center justify-center gap-2 text-center"
        >
          <p className="font-display cinema-gold-title text-base font-bold sm:text-lg">
            Зажигаем звёзды обсерватории…
          </p>
        </div>
      )}
      {contextLost && (
        <div
          role="status"
          className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 px-6 text-center"
          style={{
            background:
              'radial-gradient(ellipse 80% 70% at 50% 35%, #11224a 0%, #071026 55%, #040814 100%)',
          }}
        >
          <p className="font-display cinema-gold-title text-xl font-bold sm:text-2xl">
            Звёздная обсерватория в безопасном режиме
          </p>
          <p className="max-w-md text-xs leading-relaxed text-[#cbefff] sm:text-sm">
            Весь прогресс сохранён. Можете спокойно продолжать квест или заново
            включить 3D-сцену.
          </p>
          <button
            type="button"
            onClick={() => {
              setContextLost(false);
              setSceneMountKey((k) => k + 1);
            }}
            className="cinema-btn-gold inline-flex min-h-[42px] items-center gap-2 rounded-xl px-5 py-2 text-xs font-bold"
          >
            Восстановить 3D-сцену
          </button>
        </div>
      )}
      {/* Warm cinematic edge vignette framing the 3D observatory without dimming center heroes */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 76% 72% at 50% 44%, rgba(5,11,24,0) 52%, rgba(8,14,30,0.34) 80%, rgba(3,6,15,0.68) 100%), radial-gradient(circle at 50% 100%, rgba(230,184,92,0.06) 0%, rgba(5,11,24,0) 48%)',
        }}
      />
    </div>
  );
};
