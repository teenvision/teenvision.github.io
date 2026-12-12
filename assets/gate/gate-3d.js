import * as THREE from "./three.module.min.js";

(function () {
  const canvas = document.getElementById("gate-canvas");
  const statusEl = document.getElementById("gate-webgl-status");
  if (!canvas) return;

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isMobile = window.innerWidth < 768;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
  } catch {
    if (statusEl) statusEl.textContent = "ATMOSPHERIC FALLBACK";
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x040509, 0.036);

  const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 140);
  camera.position.set(0, 0, 10.5);

  // 1. Volumetric Obsidian Nebula Backdrop Shader
  const skyGeo = new THREE.PlaneGeometry(80, 48);
  const skyMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uWarp: { value: 0 },
    },
    depthWrite: false,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec2 uPointer;
      uniform float uWarp;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.04;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 uv = vUv - 0.5;
        uv.x *= 1.6;
        float t = uTime * 0.14;
        vec2 shift = uv + uPointer * 0.06;

        float n1 = fbm(shift * 1.9 + vec2(t, -t * 0.6));
        float n2 = fbm(shift * 3.1 - vec2(t * 0.8, n1 * 1.4));
        float ribbon = smoothstep(0.32, 0.86, n1 * 0.65 + n2 * 0.55);

        vec3 base = vec3(0.014, 0.018, 0.032);
        vec3 gold = vec3(0.96, 0.58, 0.08);
        vec3 cyan = vec3(0.14, 0.58, 0.88);

        float focus = exp(-length(shift - vec2(0.32, 0.04)) * 1.95);
        vec3 col = base;
        col += gold * ribbon * (0.16 + 0.34 * focus + uWarp * 0.45);
        col += cyan * (1.0 - ribbon) * 0.09 * exp(-length(shift + vec2(0.35, -0.2)) * 1.4);

        float vig = smoothstep(1.32, 0.18, length(uv));
        col *= mix(0.45, 1.05, vig);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.position.set(0, 0, -24);
  scene.add(skyMesh);

  // 2. Centerpiece 3D Obsidian Vault Artifact (Fresnel Shader + Wireframe + Orbital Rings)
  const vaultGroup = new THREE.Group();
  scene.add(vaultGroup);

  const coreGeo = new THREE.IcosahedronGeometry(2.05, 1);
  const coreMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uGold: { value: new THREE.Color(0xf59e0b) },
      uCyan: { value: new THREE.Color(0x38bdf8) },
    },
    vertexShader: `
      varying vec3 vNormalWorld;
      varying vec3 vViewDir;
      varying vec3 vPos;
      void main() {
        vPos = position;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uGold;
      uniform vec3 uCyan;
      varying vec3 vNormalWorld;
      varying vec3 vViewDir;
      varying vec3 vPos;

      void main() {
        float fresnel = pow(1.0 - clamp(dot(normalize(vNormalWorld), normalize(vViewDir)), 0.0, 1.0), 2.35);
        float pulse = 0.5 + 0.5 * sin(uTime * 1.4 + vPos.y * 2.2);
        vec3 rimColor = mix(uGold, uCyan, pulse * 0.42);
        vec3 interior = vec3(0.025, 0.028, 0.045);
        vec3 col = mix(interior, rimColor * 1.55, fresnel);
        col += rimColor * 0.08 * pulse;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const coreMesh = new THREE.Mesh(coreGeo, coreMat);
  vaultGroup.add(coreMesh);

  const cageGeo = new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(2.48, 1));
  const cageMat = new THREE.LineBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.34,
  });
  const cageMesh = new THREE.LineSegments(cageGeo, cageMat);
  vaultGroup.add(cageMesh);

  const ringSpecs = [
    { r: 3.15, tube: 0.02, rx: 1.15, ry: 0.35, color: 0xfbbf24, opacity: 0.55 },
    { r: 3.65, tube: 0.014, rx: -0.75, ry: 0.9, color: 0x38bdf8, opacity: 0.42 },
    { r: 4.25, tube: 0.011, rx: 0.42, ry: -1.1, color: 0xf59e0b, opacity: 0.25 },
  ];
  const rings = ringSpecs.map((spec) => {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(spec.r, spec.tube, 12, 120),
      new THREE.MeshBasicMaterial({
        color: spec.color,
        transparent: true,
        opacity: spec.opacity,
      })
    );
    const sat = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 12, 12),
      new THREE.MeshBasicMaterial({ color: spec.color })
    );
    sat.position.set(spec.r, 0, 0);
    g.add(ring, sat);
    g.rotation.set(spec.rx, spec.ry, 0);
    vaultGroup.add(g);
    return g;
  });

  // 3. GPU Depth-of-Field Bokeh Particles
  const pCount = isMobile ? 650 : 1400;
  const pPos = new Float32Array(pCount * 3);
  const pScale = new Float32Array(pCount);
  const pMix = new Float32Array(pCount);
  for (let i = 0; i < pCount; i++) {
    pPos[i * 3] = (Math.random() - 0.5) * 32;
    pPos[i * 3 + 1] = (Math.random() - 0.5) * 20;
    pPos[i * 3 + 2] = Math.random() * 26 - 20;
    pScale[i] = 0.5 + Math.random() * 2.4;
    pMix[i] = Math.random();
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute("aScale", new THREE.BufferAttribute(pScale, 1));
  pGeo.setAttribute("aMix", new THREE.BufferAttribute(pMix, 1));

  const pMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uWarp: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float aScale;
      attribute float aMix;
      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uWarp;
      varying float vMix;
      varying float vAlpha;
      void main() {
        vMix = aMix;
        vec3 pos = position;
        pos.z = mod(pos.z + uTime * (0.55 + uWarp * 9.0) + 20.0, 26.0) - 20.0;
        pos.y += sin(uTime * 0.45 + pos.x * 0.4) * 0.25;
        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = aScale * (26.0 * uPixelRatio) / max(1.0, -mv.z);
        vAlpha = smoothstep(-22.0, -4.0, pos.z) * (0.28 + 0.52 * aScale / 2.9);
      }
    `,
    fragmentShader: `
      varying float vMix;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        float glow = smoothstep(0.5, 0.05, d);
        vec3 gold = vec3(0.98, 0.68, 0.18);
        vec3 cyan = vec3(0.32, 0.78, 0.98);
        vec3 col = mix(gold, cyan, step(0.72, vMix));
        gl_FragColor = vec4(col, glow * vAlpha);
      }
    `,
  });
  const particles = new THREE.Points(pGeo, pMat);
  scene.add(particles);

  function layoutStage() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, w < 768 ? 1.5 : 2));
    renderer.setSize(w, h, false);

    if (w >= 900) {
      vaultGroup.position.set(2.8, 0.05, 0);
      vaultGroup.scale.setScalar(1.0);
    } else {
      vaultGroup.position.set(0, 1.45, -1.6);
      vaultGroup.scale.setScalar(0.74);
    }
  }
  layoutStage();
  window.addEventListener("resize", layoutStage);

  let targetX = 0;
  let targetY = 0;
  let curX = 0;
  let curY = 0;
  window.addEventListener(
    "pointermove",
    (e) => {
      targetX = (e.clientX / window.innerWidth - 0.5) * 2;
      targetY = -(e.clientY / window.innerHeight - 0.5) * 2;
    },
    { passive: true }
  );

  let warping = false;
  let warpStart = 0;
  window.__GATE_WARP__ = () =>
    new Promise((resolve) => {
      if (reduceMotion) {
        resolve();
        return;
      }
      warping = true;
      warpStart = performance.now();
      setTimeout(resolve, 560);
    });

  if (statusEl) statusEl.textContent = "THREE.JS WEBGL ACTIVE";

  const clock = new THREE.Clock();
  let rafId = null;

  function renderFrame() {
    const elapsed = clock.getElapsedTime();
    curX += (targetX - curX) * 0.06;
    curY += (targetY - curY) * 0.06;

    let warpProgress = 0;
    if (warping) {
      warpProgress = Math.min(1, (performance.now() - warpStart) / 560);
    }
    const easeIn = warpProgress * warpProgress * warpProgress;

    skyMat.uniforms.uTime.value = elapsed;
    skyMat.uniforms.uPointer.value.set(curX, curY);
    skyMat.uniforms.uWarp.value = easeIn;
    coreMat.uniforms.uTime.value = elapsed;
    pMat.uniforms.uTime.value = elapsed;
    pMat.uniforms.uWarp.value = easeIn;

    coreMesh.rotation.y = elapsed * 0.22 + curX * 0.25;
    coreMesh.rotation.x = elapsed * 0.13 + curY * 0.18;
    cageMesh.rotation.y = -elapsed * 0.16 + curX * 0.2;
    cageMesh.rotation.z = elapsed * 0.09;

    rings[0].rotation.z = elapsed * (0.34 + easeIn * 3.0);
    rings[1].rotation.z = -elapsed * (0.26 + easeIn * 2.4);
    rings[2].rotation.z = elapsed * (0.18 + easeIn * 1.8);

    camera.position.x = curX * 0.55;
    camera.position.y = curY * 0.35;
    camera.position.z = 10.5 - easeIn * 7.2;
    camera.fov = 48 + easeIn * 28;
    camera.updateProjectionMatrix();
    camera.lookAt(vaultGroup.position.x * 0.35, 0, 0);

    renderer.render(scene, camera);

    if (!reduceMotion) {
      rafId = requestAnimationFrame(renderFrame);
    }
  }

  renderFrame();

  document.addEventListener("visibilitychange", () => {
    if (reduceMotion) return;
    if (document.hidden && rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    } else if (!document.hidden && !rafId) {
      clock.getDelta();
      rafId = requestAnimationFrame(renderFrame);
    }
  });
})();
