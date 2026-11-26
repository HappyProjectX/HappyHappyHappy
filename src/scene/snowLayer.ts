import * as THREE from 'three';

export interface SnowLayer {
  points: THREE.Points;
  update: (params: {
    elapsed: number;
    dt: number;
    pixelRatio: number;
    paused: boolean;
    active: boolean;
    windX: number;
    reducedMotion: boolean;
  }) => void;
  dispose: () => void;
}

const VOLUME_HEIGHT = 10.4;
const FLOOR_Y = 0.08;

export function createSnowLayer(
  scene: THREE.Scene,
  isSoftwareGl: boolean,
): SnowLayer {
  const count = isSoftwareGl ? 130 : 300;

  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  const fallSpeeds = new Float32Array(count);
  const scales = new Float32Array(count);
  const swayFreqs = new Float32Array(count);
  const crystalMix = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    // Deterministic low-discrepancy distribution across observatory hall
    const u1 = ((i * 0.61803398875) % 1 + 1) % 1;
    const u2 = ((i * 0.38196601125 + 0.17) % 1 + 1) % 1;
    const u3 = ((i * 0.7548776662 + 0.43) % 1 + 1) % 1;

    positions[i * 3] = (u1 - 0.5) * 19.5;
    positions[i * 3 + 1] = FLOOR_Y + u2 * VOLUME_HEIGHT;
    positions[i * 3 + 2] = -14.2 + u3 * 14.5;

    seeds[i] = i * 1.913 + (i % 7) * 0.57;
    fallSpeeds[i] = 0.48 + ((i * 13) % 17) * 0.042;
    scales[i] = 0.58 + ((i * 19) % 15) * 0.085;
    swayFreqs[i] = 0.42 + ((i * 11) % 9) * 0.075;
    crystalMix[i] = ((i * 23) % 100) / 100;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  geometry.setAttribute('aFallSpeed', new THREE.BufferAttribute(fallSpeeds, 1));
  geometry.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
  geometry.setAttribute('aSwayFreq', new THREE.BufferAttribute(swayFreqs, 1));
  geometry.setAttribute('aCrystalMix', new THREE.BufferAttribute(crystalMix, 1));

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uOpacity: { value: 0 },
      uWindX: { value: 0 },
      uVolumeHeight: { value: VOLUME_HEIGHT },
      uFloorY: { value: FLOOR_Y },
    },
    vertexShader: /* glsl */ `
      attribute float aSeed;
      attribute float aFallSpeed;
      attribute float aScale;
      attribute float aSwayFreq;
      attribute float aCrystalMix;

      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uWindX;
      uniform float uVolumeHeight;
      uniform float uFloorY;

      varying float vAlpha;
      varying float vCrystal;
      varying float vSpin;

      void main() {
        vec3 pos = position;

        // Smooth GPU-wrapped vertical fall
        float rawY = position.y - uTime * aFallSpeed - uFloorY;
        float wrappedY = mod(mod(rawY, uVolumeHeight) + uVolumeHeight, uVolumeHeight);
        pos.y = uFloorY + wrappedY;

        // Multi-harmonic gentle winter breeze & swaying flutter
        float t = uTime * aSwayFreq + aSeed;
        pos.x += sin(t) * 0.46 + cos(t * 0.53 + aSeed * 1.4) * 0.24 + uWindX * (0.35 + aCrystalMix * 0.45);
        pos.z += cos(t * 0.87 + aSeed * 0.8) * 0.34;

        // Fade softly near ceiling spawn and just before touching obsidian floor
        float topFade = smoothstep(uVolumeHeight, uVolumeHeight - 1.35, wrappedY);
        float bottomFade = smoothstep(0.0, 0.95, wrappedY);
        vAlpha = topFade * bottomFade * (0.52 + 0.42 * sin(uTime * 1.6 + aSeed * 2.3) * 0.5 + 0.22);
        vCrystal = aCrystalMix;
        vSpin = uTime * (0.55 + aCrystalMix * 0.8) + aSeed;

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        float dist = max(1.4, -mvPosition.z);
        float baseSize = 18.0 + aScale * 24.0;
        gl_PointSize = clamp((baseSize * uPixelRatio) / dist, 2.2, 34.0);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;

      varying float vAlpha;
      varying float vCrystal;
      varying float vSpin;

      void main() {
        vec2 p = gl_PointCoord - vec2(0.5);
        float r = length(p) * 2.0;
        if (r > 1.0) discard;

        // Rotate UV for 6-branch snow crystal sparkle
        float c = cos(vSpin);
        float s = sin(vSpin);
        vec2 rp = mat2(c, -s, s, c) * p;

        // Soft powdery core
        float softFlake = exp(-r * r * 5.4);

        // Delicate 6-point hexagonal crystal branches on larger flakes
        float b1 = exp(-abs(rp.y) * 18.0) * exp(-abs(rp.x) * 4.0);
        vec2 rot60 = mat2(0.5, -0.866025, 0.866025, 0.5) * rp;
        float b2 = exp(-abs(rot60.y) * 18.0) * exp(-abs(rot60.x) * 4.0);
        vec2 rot120 = mat2(-0.5, -0.866025, 0.866025, -0.5) * rp;
        float b3 = exp(-abs(rot120.y) * 18.0) * exp(-abs(rot120.x) * 4.0);
        float crystal = clamp(b1 + b2 + b3, 0.0, 1.0) * smoothstep(0.38, 0.92, vCrystal) * (1.0 - r);

        float shape = clamp(softFlake * 0.78 + crystal * 0.68, 0.0, 1.0);
        float alpha = shape * vAlpha * uOpacity;
        if (alpha < 0.01) discard;

        vec3 frostBlue = vec3(0.84, 0.94, 1.0);
        vec3 snowWhite = vec3(0.98, 0.99, 1.0);
        vec3 color = mix(frostBlue, snowWhite, clamp(softFlake + crystal * 0.5, 0.0, 1.0));
        gl_FragColor = vec4(color, alpha * 0.82);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 3;
  points.visible = false;
  scene.add(points);

  let snowClock = 0;
  let smoothWindX = 0;

  return {
    points,
    update: ({
      dt,
      pixelRatio,
      paused,
      active,
      windX,
      reducedMotion,
    }) => {
      const safeDt = Math.max(0.001, dt);
      if (!paused) {
        snowClock += safeDt * (reducedMotion ? 0.45 : 1.0);
      }
      smoothWindX = THREE.MathUtils.damp(
        smoothWindX,
        paused || reducedMotion ? 0 : windX,
        2.5,
        safeDt,
      );

      const targetOpacity = active ? 1.0 : 0.0;
      material.uniforms.uOpacity.value = THREE.MathUtils.damp(
        material.uniforms.uOpacity.value,
        targetOpacity,
        2.2,
        safeDt,
      );
      material.uniforms.uTime.value = snowClock;
      material.uniforms.uPixelRatio.value = Math.min(pixelRatio, 2.0);
      material.uniforms.uWindX.value = smoothWindX;

      points.visible = material.uniforms.uOpacity.value > 0.008;
    },
    dispose: () => {
      scene.remove(points);
      geometry.dispose();
      material.dispose();
    },
  };
}
