import * as THREE from "/assets/gate/three.module.min.js";

(function () {
  const canvas = document.getElementById("cinema-canvas");
  if (!canvas) return;

  const mode = canvas.dataset.cinemaMode || "world";
  const isWorld = mode === "world";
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
    canvas.dataset.webgl = "fallback";
    return;
  }

  canvas.dataset.webgl = "active";
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x040509, isWorld ? 0.018 : 0.026);

  const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 220);
  camera.position.set(0, 0.8, 8.5);

  // 1. Volumetric Sky Dome Plane (4-chapter color-grading shader)
  const skyGeo = new THREE.PlaneGeometry(320, 180);
  const skyMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uScroll: { value: 0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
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
      uniform float uScroll;
      uniform vec2 uPointer;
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
          p *= 2.02;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 uv = vUv - 0.5;
        uv.x *= 1.65;
        float t = uTime * 0.1;
        vec2 p = uv + uPointer * 0.04;

        float n = fbm(p * 1.85 + vec2(t, uScroll * 1.4 - t * 0.5));
        float n2 = fbm(p * 3.1 - vec2(t * 0.7, n * 1.3));
        float flow = smoothstep(0.28, 0.88, n * 0.62 + n2 * 0.52);

        // 4-Chapter Color Grading
        vec3 base = vec3(0.015, 0.018, 0.032);
        vec3 ch0 = vec3(0.95, 0.58, 0.09); // Hero: Molten Amber
        vec3 ch1 = vec3(0.20, 0.62, 0.94); // Honors: Titanium Sapphire
        vec3 ch2 = vec3(0.96, 0.72, 0.24); // Blog: Starlight Gold
        vec3 ch3 = vec3(0.88, 0.34, 0.48); // Gallery: Darkroom Ember

        vec3 grade = mix(ch0, ch1, smoothstep(0.15, 0.42, uScroll));
        grade = mix(grade, ch2, smoothstep(0.42, 0.70, uScroll));
        grade = mix(grade, ch3, smoothstep(0.70, 0.95, uScroll));

        float horizon = exp(-abs(uv.y + 0.12) * 3.2);
        vec3 col = base + grade * flow * (0.14 + 0.20 * horizon);
        col += vec3(0.10, 0.32, 0.55) * (1.0 - flow) * 0.08;

        float vig = smoothstep(1.38, 0.22, length(uv));
        col *= mix(0.48, 1.04, vig);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.position.set(0, 0, -120);
  scene.add(skyMesh);

  // 2. Animated GLSL Cyber-Basalt Topographic Wave Horizon
  const terrainGeo = new THREE.PlaneGeometry(140, 150, isMobile ? 44 : 76, isMobile ? 44 : 76);
  terrainGeo.rotateX(-Math.PI / 2);
  const terrainMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uScroll: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      uniform float uTime;
      uniform float uScroll;
      varying vec3 vWorld;
      varying float vElev;

      void main() {
        vec3 pos = position;
        float wave1 = sin(pos.x * 0.17 + uTime * 0.55) * cos(pos.z * 0.14 - uTime * 0.35) * 1.45;
        float wave2 = sin((pos.x + pos.z) * 0.09 + uTime * 0.32 + uScroll * 4.0) * 1.1;
        pos.y += wave1 + wave2;
        vElev = pos.y;
        vec4 worldPos = modelMatrix * vec4(pos, 1.0);
        vWorld = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uScroll;
      varying vec3 vWorld;
      varying float vElev;

      void main() {
        float gridX = abs(fract(vWorld.x * 0.25 - 0.5) - 0.5) / fwidth(vWorld.x * 0.25);
        float gridZ = abs(fract(vWorld.z * 0.25 - 0.5) - 0.5) / fwidth(vWorld.z * 0.25);
        float line = 1.0 - min(min(gridX, gridZ), 1.0);
        float contour = 1.0 - smoothstep(0.0, 0.14, abs(fract(vElev * 0.8) - 0.5));

        vec3 gold = vec3(0.96, 0.62, 0.12);
        vec3 cyan = vec3(0.22, 0.74, 0.98);
        vec3 tint = mix(gold, cyan, smoothstep(0.18, 0.55, uScroll));
        tint = mix(tint, gold, smoothstep(0.60, 0.90, uScroll));

        float distFade = exp(-length(vWorld.xz - vec2(0.0, -30.0)) * 0.018);
        float alpha = (line * 0.22 + contour * 0.16) * distFade;
        gl_FragColor = vec4(tint, clamp(alpha, 0.0, 0.38));
      }
    `,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.position.set(0, -6.2, -38);
  scene.add(terrainMesh);

  // 3. Hero 3D Holographic Orbital Pedestal & Scroll Corridor Monoliths (world mode)
  const heroOrbitGroup = new THREE.Group();
  const monoliths = [];
  if (isWorld) {
    const r1 = new THREE.Mesh(
      new THREE.TorusGeometry(3.35, 0.018, 12, 110),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.42 })
    );
    r1.rotation.set(1.22, 0.32, 0);
    const r2 = new THREE.Mesh(
      new THREE.TorusGeometry(4.05, 0.012, 10, 110),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.3 })
    );
    r2.rotation.set(-0.78, 0.88, 0);
    const halo = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(2.65, 1)),
      new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.14 })
    );
    heroOrbitGroup.add(r1, r2, halo);
    heroOrbitGroup.userData = { r1, r2, halo };
    scene.add(heroOrbitGroup);

    // Floating 3D Faceted Monoliths along scroll corridor (left & right framing)
    const shardGeo = new THREE.OctahedronGeometry(1.15, 0);
    const shardEdgeGeo = new THREE.EdgesGeometry(shardGeo);
    const solidMat = new THREE.MeshBasicMaterial({ color: 0x0b0d16, transparent: true, opacity: 0.72 });
    const edgeGold = new THREE.LineBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.36 });
    const edgeCyan = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.32 });

    const nodePoints = [];
    for (let i = 0; i < 16; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const z = -9 - i * 3.8;
      const x = side * (6.2 + (i % 3) * 2.1);
      const y = ((i % 5) - 2) * 1.45;

      const g = new THREE.Group();
      const m = new THREE.Mesh(shardGeo, solidMat);
      const e = new THREE.LineSegments(shardEdgeGeo, i % 3 === 0 ? edgeCyan : edgeGold);
      g.add(m, e);
      g.position.set(x, y, z);
      g.scale.setScalar(0.65 + (i % 4) * 0.28);
      g.userData = { baseY: y, speed: 0.2 + (i % 5) * 0.08, phase: i * 0.8 };
      scene.add(g);
      monoliths.push(g);
      nodePoints.push(new THREE.Vector3(x, y, z));
    }

    // Star constellation lines connecting corridor monoliths
    const constGeo = new THREE.BufferGeometry().setFromPoints(nodePoints);
    const constLine = new THREE.Line(
      constGeo,
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.12 })
    );
    scene.add(constLine);
  }

  // 4. GPU Depth-of-Field Bokeh Embers & Stardust
  const pCount = isMobile ? 650 : (isWorld ? 1600 : 850);
  const pPos = new Float32Array(pCount * 3);
  const pScale = new Float32Array(pCount);
  const pMix = new Float32Array(pCount);
  for (let i = 0; i < pCount; i++) {
    pPos[i * 3] = (Math.random() - 0.5) * 44;
    pPos[i * 3 + 1] = (Math.random() - 0.5) * 24;
    pPos[i * 3 + 2] = -Math.random() * 88 + 8;
    pScale[i] = 0.45 + Math.random() * 2.3;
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
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float aScale;
      attribute float aMix;
      uniform float uTime;
      uniform float uPixelRatio;
      varying float vMix;
      varying float vAlpha;
      void main() {
        vMix = aMix;
        vec3 pos = position;
        pos.y += sin(uTime * 0.4 + pos.x * 0.35 + pos.z * 0.2) * 0.35;
        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = aScale * (24.0 * uPixelRatio) / max(1.0, -mv.z);
        vAlpha = smoothstep(-85.0, -6.0, mv.z) * (0.24 + 0.52 * aScale / 2.75);
      }
    `,
    fragmentShader: `
      varying float vMix;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        float glow = smoothstep(0.5, 0.04, d);
        vec3 gold = vec3(0.98, 0.68, 0.20);
        vec3 cyan = vec3(0.32, 0.78, 0.98);
        vec3 rose = vec3(0.96, 0.45, 0.58);
        vec3 col = vMix > 0.8 ? rose : mix(gold, cyan, step(0.56, vMix));
        gl_FragColor = vec4(col, glow * vAlpha);
      }
    `,
  });
  const particles = new THREE.Points(pGeo, pMat);
  scene.add(particles);

  function layout() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, w < 768 ? 1.5 : 2));
    renderer.setSize(w, h, false);

    if (isWorld) {
      if (w >= 900) {
        heroOrbitGroup.position.set(2.9, -0.35, -1.2);
        heroOrbitGroup.scale.setScalar(1.0);
      } else {
        heroOrbitGroup.position.set(0, -1.75, -2.5);
        heroOrbitGroup.scale.setScalar(0.75);
      }
    }
  }
  layout();
  window.addEventListener("resize", layout);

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

  let targetScroll = 0;
  let curScroll = 0;
  const progressBar = document.getElementById("cinema-progress");
  const chapterEl = document.getElementById("cinema-chapter");

  const CHAPTERS = [
    { at: 0.0, label: "SCENE 00 · HERO" },
    { at: 0.24, label: "SCENE 01 · HONORS" },
    { at: 0.54, label: "SCENE 02 · BLOG" },
    { at: 0.80, label: "SCENE 03 · GALLERY" },
  ];

  function updateScrollTarget() {
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    targetScroll = Math.max(0, Math.min(1, window.scrollY / maxScroll));
    if (progressBar) {
      progressBar.style.width = `${(targetScroll * 100).toFixed(1)}%`;
    }
    if (chapterEl) {
      let label = CHAPTERS[0].label;
      for (const ch of CHAPTERS) {
        if (targetScroll >= ch.at) label = ch.label;
      }
      chapterEl.textContent = label;
    }
  }

  if (isWorld) {
    window.addEventListener("scroll", updateScrollTarget, { passive: true });
    updateScrollTarget();
  }

  const clock = new THREE.Clock();
  let rafId = null;

  function renderFrame() {
    const elapsed = clock.getElapsedTime();
    curX += (targetX - curX) * 0.06;
    curY += (targetY - curY) * 0.06;
    curScroll += (targetScroll - curScroll) * 0.08;

    skyMat.uniforms.uTime.value = elapsed;
    skyMat.uniforms.uScroll.value = curScroll;
    skyMat.uniforms.uPointer.value.set(curX, curY);

    terrainMat.uniforms.uTime.value = elapsed;
    terrainMat.uniforms.uScroll.value = curScroll;
    pMat.uniforms.uTime.value = elapsed;

    if (isWorld) {
      const { r1, r2, halo } = heroOrbitGroup.userData;
      r1.rotation.z = elapsed * 0.25;
      r2.rotation.z = -elapsed * 0.19;
      halo.rotation.y = elapsed * 0.12;
      halo.rotation.x = elapsed * 0.07;

      for (const m of monoliths) {
        const { baseY, speed, phase } = m.userData;
        m.rotation.y = elapsed * speed + phase;
        m.rotation.x = elapsed * speed * 0.6;
        m.position.y = baseY + Math.sin(elapsed * 0.7 + phase) * 0.35;
      }

      const camZ = 8.5 - curScroll * 46.0;
      const camY = 0.8 - Math.sin(curScroll * Math.PI) * 0.9 + curY * 0.4;
      const camX = curX * 0.65 + Math.sin(curScroll * Math.PI * 2) * 0.75;
      camera.position.set(camX, camY, camZ);
      camera.lookAt(curX * 0.2, camY - 0.15, camZ - 16.0);
      skyMesh.position.z = camZ - 115;
    } else {
      camera.position.set(curX * 0.45, 0.7 + curY * 0.3, 8.5);
      camera.lookAt(0, 0.3, -18);
    }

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
