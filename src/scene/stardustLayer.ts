import * as THREE from 'three';

export interface StardustLayer {
  points: THREE.Points;
  update: (params: {
    elapsed: number;
    dt: number;
    pixelRatio: number;
    paused: boolean;
    inputX: number;
    inputY: number;
    swirlX: number;
    swirlY: number;
    activity: number;
    accentHex: number;
  }) => void;
  dispose: () => void;
}

/**
 * Normalizes screen pointer coordinates into clamped [-1, 1] viewport space
 * for subtle stardust parallax response.
 */
export function normalizePointerParallax(
  clientX: number,
  clientY: number,
  width: number,
  height: number,
): { x: number; y: number } {
  if (width <= 0 || height <= 0) {
    return { x: 0, y: 0 };
  }
  const nx = Math.max(-1, Math.min(1, (clientX / width) * 2 - 1)) || 0;
  const ny = Math.max(-1, Math.min(1, -((clientY / height) * 2 - 1))) || 0;
  return { x: nx, y: ny };
}

/**
 * Maps DeviceOrientation tilt angles (gamma: left/right, beta: front/back)
 * into bounded [-1, 1] parallax coordinates around a natural viewing angle (~42 deg).
 */
export function normalizeDeviceTiltParallax(
  gamma: number | null | undefined,
  beta: number | null | undefined,
): { x: number; y: number } | null {
  if (
    typeof gamma !== 'number' ||
    typeof beta !== 'number' ||
    !Number.isFinite(gamma) ||
    !Number.isFinite(beta)
  ) {
    return null;
  }
  const x = Math.max(-1, Math.min(1, gamma / 32)) || 0;
  const y = Math.max(-1, Math.min(1, (beta - 42) / 28)) || 0;
  return { x, y };
}

export function createStardustLayer(
  scene: THREE.Scene,
  isSoftwareGl: boolean,
): StardustLayer {
  const count = isSoftwareGl ? 96 : 192;

  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  const scales = new Float32Array(count);
  const colorMix = new Float32Array(count);
  const depths = new Float32Array(count);

  // Golden-angle quasi-random distribution inside the Astral Observatory volume
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const angle = i * 2.399963229728653;
    const spread = 1.15 + Math.sqrt(t) * 8.6;

    const x = Math.cos(angle) * spread * 1.12;
    const y = 0.45 + ((i * 0.61803398875) % 1) * 7.45;
    const z = -6.8 + Math.sin(angle) * spread * 0.52;

    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;

    seeds[i] = i * 1.371 + (i % 11) * 0.43;
    scales[i] = 0.55 + ((i * 17) % 13) * 0.09;
    colorMix[i] = ((i * 29) % 100) / 100;
    depths[i] = 0.28 + ((i * 7) % 10) * 0.08;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  geometry.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
  geometry.setAttribute('aColorMix', new THREE.BufferAttribute(colorMix, 1));
  geometry.setAttribute('aDepth', new THREE.BufferAttribute(depths, 1));

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uParallax: { value: new THREE.Vector2(0, 0) },
      uSwirl: { value: new THREE.Vector2(0, 0) },
      uActivity: { value: 1.0 },
      uAccentColor: { value: new THREE.Color(0x7dd3fc) },
    },
    vertexShader: /* glsl */ `
      attribute float aSeed;
      attribute float aScale;
      attribute float aColorMix;
      attribute float aDepth;

      uniform float uTime;
      uniform float uPixelRatio;
      uniform vec2 uParallax;
      uniform vec2 uSwirl;
      uniform float uActivity;

      varying float vTwinkle;
      varying float vColorMix;
      varying float vFlare;

      void main() {
        vec3 pos = position;

        // Gentle astral orbital float per grain
        float phase = aSeed + uTime * (0.28 + aDepth * 0.16);
        pos.x += sin(phase) * (0.22 + aDepth * 0.18);
        pos.y += cos(phase * 0.83 + aSeed) * 0.19;
        pos.z += sin(phase * 0.67 + aSeed * 1.9) * 0.16;

        // Depth-weighted parallax reaction to device tilt or mouse cursor
        float parallaxStrength = 0.42 + aDepth * 0.95;
        pos.x += uParallax.x * parallaxStrength;
        pos.y += uParallax.y * parallaxStrength * 0.62;

        // Subtle eddy swirl when cursor/device sweeps quickly
        float swirlFactor = sin(aSeed + uTime * 1.4) * 0.35 + 0.65;
        pos.x += uSwirl.x * aDepth * 0.55 * swirlFactor;
        pos.y += uSwirl.y * aDepth * 0.45 * swirlFactor;

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        float dist = max(1.2, -mvPosition.z);

        // Multi-harmonic star shimmer + motion sparkle boost
        float waveA = 0.5 + 0.5 * sin(uTime * (1.7 + aDepth * 1.5) + aSeed * 3.1);
        float waveB = 0.5 + 0.5 * sin(uTime * 3.9 + aSeed * 5.7);
        float motionBoost = clamp(length(uSwirl) * 0.9 + length(uParallax) * 0.15, 0.0, 0.55);

        vTwinkle = mix(0.28, 1.0, waveA * 0.65 + waveB * 0.35) * uActivity + motionBoost * 0.35;
        vFlare = smoothstep(0.62, 1.0, waveA * waveB + motionBoost * 0.4);
        vColorMix = aColorMix;

        float baseSize = (18.0 + aScale * 17.0) * (0.82 + 0.45 * waveA + motionBoost * 0.3);
        gl_PointSize = clamp((baseSize * uPixelRatio) / dist, 2.0, 42.0);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uAccentColor;

      varying float vTwinkle;
      varying float vColorMix;
      varying float vFlare;

      void main() {
        vec2 centered = gl_PointCoord - vec2(0.5);
        float r = length(centered) * 2.0;
        if (r > 1.0) discard;

        // Soft glowing dust core + crisp 4-point star glint on brightest twinkle peaks
        float core = exp(-r * r * 6.8);
        float crossH = exp(-abs(centered.y) * 22.0) * exp(-abs(centered.x) * 5.2);
        float crossV = exp(-abs(centered.x) * 22.0) * exp(-abs(centered.y) * 5.2);
        float glint = (crossH + crossV) * 0.55 * vFlare;

        float alpha = clamp((core * 0.82 + glint) * vTwinkle, 0.0, 1.0);

        vec3 warmGold = vec3(0.99, 0.87, 0.54);
        vec3 lunarIce = vec3(0.55, 0.86, 1.0);
        vec3 baseTint = mix(lunarIce, warmGold, smoothstep(0.25, 0.82, vColorMix));
        vec3 tinted = mix(baseTint, uAccentColor, 0.24 * (1.0 - vColorMix));
        vec3 finalColor = mix(tinted, vec3(1.0, 0.98, 0.92), core * 0.52 + vFlare * 0.28);

        gl_FragColor = vec4(finalColor, alpha * 0.86);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 2;
  scene.add(points);

  const _accentTarget = new THREE.Color(0x7dd3fc);
  let smoothParallaxX = 0;
  let smoothParallaxY = 0;
  let smoothSwirlX = 0;
  let smoothSwirlY = 0;

  return {
    points,
    update: ({
      elapsed,
      dt,
      pixelRatio,
      paused,
      inputX,
      inputY,
      swirlX,
      swirlY,
      activity,
      accentHex,
    }) => {
      const safeDt = Math.max(0.001, dt);
      smoothParallaxX = THREE.MathUtils.damp(
        smoothParallaxX,
        paused ? 0 : inputX,
        3.8,
        safeDt,
      );
      smoothParallaxY = THREE.MathUtils.damp(
        smoothParallaxY,
        paused ? 0 : inputY,
        3.8,
        safeDt,
      );
      smoothSwirlX = THREE.MathUtils.damp(smoothSwirlX, swirlX, 5.2, safeDt);
      smoothSwirlY = THREE.MathUtils.damp(smoothSwirlY, swirlY, 5.2, safeDt);

      material.uniforms.uTime.value = elapsed;
      material.uniforms.uPixelRatio.value = Math.min(pixelRatio, 2.0);
      material.uniforms.uParallax.value.set(smoothParallaxX, smoothParallaxY);
      material.uniforms.uSwirl.value.set(smoothSwirlX, smoothSwirlY);
      material.uniforms.uActivity.value = THREE.MathUtils.damp(
        material.uniforms.uActivity.value,
        paused ? 0.45 : activity,
        4.0,
        safeDt,
      );

      _accentTarget.setHex(accentHex);
      material.uniforms.uAccentColor.value.lerp(_accentTarget, 0.08);
    },
    dispose: () => {
      scene.remove(points);
      geometry.dispose();
      material.dispose();
    },
  };
}
