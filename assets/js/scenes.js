/* Elementos 3D interactivos:
   1. Hero: objeto geométrico que se gira arrastrando y cambia de forma al hacer clic (Three.js)
   2. Proyecto voley: pista 3D con un balón que va y viene; tócalo para rematar (Three.js)
   3. Stack: esfera de tecnologías en CSS 3D que se arrastra con inercia (sin dependencias) */

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/* Ejecuta el bucle solo mientras el elemento está en pantalla */
function whenVisible(el, onChange) {
  if (!('IntersectionObserver' in window)) { onChange(true); return; }
  new IntersectionObserver(([e]) => onChange(e.isIntersecting), { rootMargin: '100px' }).observe(el);
}

/* ---------------------------------------------------------------------------
   3. Esfera de tecnologías (CSS 3D) — no depende de WebGL
--------------------------------------------------------------------------- */
function initTagSphere() {
  const root = document.getElementById('tagsphere');
  if (!root) return;
  const items = [...root.querySelectorAll('li')];
  const n = items.length;

  // Puntos repartidos uniformemente sobre la esfera (espiral de Fibonacci)
  const pts = items.map((_, i) => {
    const y = 1 - (i / (n - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const phi = i * Math.PI * (3 - Math.sqrt(5));
    return [Math.cos(phi) * r, y, Math.sin(phi) * r];
  });

  let rx = -0.3, ry = 0.4;                      // orientación actual
  let vx = 0, vy = reduceMotion ? 0 : 0.004;    // velocidad angular
  let dragging = false, lx = 0, ly = 0, running = false;

  const radius = () => Math.min(root.clientWidth, root.clientHeight) * 0.38;

  function render() {
    const R = radius();
    const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry);
    items.forEach((el, i) => {
      let [x, y, z] = pts[i];
      // rotación Y y luego X
      let x1 = x * cy + z * sy, z1 = -x * sy + z * cy;
      let y1 = y * cx - z1 * sx, z2 = y * sx + z1 * cx;
      const depth = (z2 + 1) / 2;               // 0 detrás, 1 delante
      el.style.transform =
        `translate(-50%, -50%) translate3d(${x1 * R}px, ${y1 * R}px, ${z2 * R}px) scale(${0.7 + depth * 0.45})`;
      el.style.opacity = (0.25 + depth * 0.75).toFixed(2);
      el.style.zIndex = Math.round(depth * 100);
    });
  }

  function loop() {
    if (!running) return;
    if (!dragging) {
      ry += vy; rx += vx;
      // vuelve suavemente a un giro lento
      vx *= 0.95;
      vy += ((reduceMotion ? 0 : 0.004) - vy) * 0.02;
    }
    render();
    requestAnimationFrame(loop);
  }

  root.addEventListener('pointerdown', (e) => {
    dragging = true; lx = e.clientX; ly = e.clientY;
    root.setPointerCapture(e.pointerId);
  });
  root.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - lx, dy = e.clientY - ly;
    lx = e.clientX; ly = e.clientY;
    vy = dx * 0.006; vx = -dy * 0.006;
    ry += vy; rx += vx;
    if (!running) render();
  });
  const end = () => { dragging = false; };
  root.addEventListener('pointerup', end);
  root.addEventListener('pointercancel', end);

  render();
  root.classList.add('is-live');
  whenVisible(root, (v) => {
    const was = running; running = v;
    if (v && !was) requestAnimationFrame(loop);
  });
}

initTagSphere();

/* ---------------------------------------------------------------------------
   Three.js (se carga después; si falla o no hay WebGL, queda la versión estática)
--------------------------------------------------------------------------- */
let THREE, OrbitControls;
try {
  THREE = await import('three');
  ({ OrbitControls } = await import('three/addons/controls/OrbitControls.js'));
} catch (err) {
  console.warn('Three.js no disponible:', err);
}

function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch { return false; }
}

function makeRenderer(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.prepend(renderer.domElement);
  return renderer;
}

function fit(renderer, camera, container) {
  const w = container.clientWidth, h = container.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

/* Paleta leída de las variables CSS para respetar el modo claro/oscuro */
const palette = () => ({
  ink: new THREE.Color(css('--ink')),
  inkSoft: new THREE.Color(css('--ink-soft')),
  paper: new THREE.Color(css('--paper')),
  paper2: new THREE.Color(css('--paper-2')),
  rule: new THREE.Color(css('--rule')),
  cobalt: new THREE.Color(css('--cobalt')),
});

/* ---------------------------------------------------------------------------
   1. Hero
--------------------------------------------------------------------------- */
function initHero() {
  const container = document.getElementById('hero3d');
  if (!container) return;
  const renderer = makeRenderer(container);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  camera.position.set(0, 0, 10.5);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x445066, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(3, 4, 5);
  scene.add(key);

  const mats = {
    core: new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.35, metalness: 0.15 }),
    ink: new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.6 }),
    paper: new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.8 }),
    line: new THREE.LineBasicMaterial({ transparent: true, opacity: 0.55 }),
  };

  const rig = new THREE.Group();
  scene.add(rig);

  // Núcleo: alterna entre varios sólidos al hacer clic
  const shapes = [
    new THREE.IcosahedronGeometry(1.25, 0),
    new THREE.OctahedronGeometry(1.4, 0),
    new THREE.DodecahedronGeometry(1.25, 0),
    new THREE.TorusKnotGeometry(0.8, 0.28, 120, 12),
    new THREE.BoxGeometry(1.7, 1.7, 1.7),
  ];
  let shapeIndex = 0;
  const core = new THREE.Mesh(shapes[0], mats.core);
  rig.add(core);

  // Jaula de alambre exterior
  const cage = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(2.05, 1)), mats.line);
  rig.add(cage);

  // Pequeños sólidos en órbita
  const orbitGeos = [
    new THREE.BoxGeometry(0.32, 0.32, 0.32),
    new THREE.TetrahedronGeometry(0.28),
    new THREE.TorusGeometry(0.2, 0.08, 10, 24),
    new THREE.SphereGeometry(0.18, 18, 12),
    new THREE.OctahedronGeometry(0.24),
    new THREE.CylinderGeometry(0.14, 0.14, 0.36, 16),
  ];
  const orbiters = orbitGeos.map((g, i) => {
    const m = new THREE.Mesh(g, i % 3 === 0 ? mats.core : i % 3 === 1 ? mats.ink : mats.paper);
    const pivot = new THREE.Group();
    pivot.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, 0);
    pivot.add(m);
    rig.add(pivot);
    return { m, pivot, r: 2.5 + (i % 3) * 0.35, speed: 0.25 + Math.random() * 0.35, phase: (i / orbitGeos.length) * Math.PI * 2, spin: Math.random() * 0.02 + 0.01 };
  });

  function paint() {
    const p = palette();
    mats.core.color.copy(p.cobalt);
    mats.ink.color.copy(p.ink);
    mats.paper.color.copy(p.paper2).lerp(p.paper, 0.5);
    mats.line.color.copy(p.ink);
  }
  paint();

  // Interacción: arrastrar gira con inercia; el puntero inclina; clic transforma
  const state = { rx: 0.35, ry: -0.5, vx: 0, vy: 0.003, tiltX: 0, tiltY: 0, burst: 0, pop: 0 };
  let dragging = false, moved = 0, lx = 0, ly = 0;

  container.addEventListener('pointerdown', (e) => {
    dragging = true; moved = 0; lx = e.clientX; ly = e.clientY;
    container.setPointerCapture(e.pointerId);
  });
  container.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - lx, dy = e.clientY - ly;
    lx = e.clientX; ly = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
    state.vy = dx * 0.008; state.vx = dy * 0.008;
    state.ry += state.vy; state.rx += state.vx;
  });
  const up = () => {
    if (dragging && moved < 6) transform();
    dragging = false;
  };
  container.addEventListener('pointerup', up);
  container.addEventListener('pointercancel', () => { dragging = false; });

  function transform() {
    shapeIndex = (shapeIndex + 1) % shapes.length;
    core.geometry = shapes[shapeIndex];
    state.burst = 1; state.pop = 1;
    state.vy += 0.12;
    if (reduceMotion) render(0);
  }

  // Inclinación suave según la posición del puntero en el hero
  const hero = document.querySelector('.hero');
  hero.addEventListener('pointermove', (e) => {
    const r = hero.getBoundingClientRect();
    state.tiltY = ((e.clientX - r.left) / r.width - 0.5) * 0.6;
    state.tiltX = ((e.clientY - r.top) / r.height - 0.5) * 0.4;
  });
  hero.addEventListener('pointerleave', () => { state.tiltX = state.tiltY = 0; });

  const clock = new THREE.Clock();
  function render(t) {
    rig.rotation.x = state.rx + state.tiltX;
    rig.rotation.y = state.ry + state.tiltY;
    cage.rotation.y = -t * 0.08;
    cage.rotation.z = t * 0.05;
    const s = 1 + state.pop * 0.25;
    core.scale.setScalar(s);
    orbiters.forEach((o) => {
      const a = o.phase + t * o.speed;
      const r = o.r + state.burst * 1.2;
      o.m.position.set(Math.cos(a) * r, Math.sin(a) * r, 0);
      o.m.rotation.x += o.spin; o.m.rotation.y += o.spin;
    });
    renderer.render(scene, camera);
  }

  let running = false;
  function loop() {
    if (!running) return;
    const t = clock.getElapsedTime();
    if (!dragging) {
      state.ry += state.vy; state.rx += state.vx;
      state.vx *= 0.94;
      state.vy += ((reduceMotion ? 0 : 0.003) - state.vy) * 0.03;
    }
    state.burst *= 0.93; state.pop *= 0.88;
    render(reduceMotion ? 0 : t);
    requestAnimationFrame(loop);
  }

  const resize = () => { fit(renderer, camera, container); render(clock.getElapsedTime()); };
  new ResizeObserver(resize).observe(container);
  resize();

  container.classList.add('is-3d');
  whenVisible(container, (v) => {
    const was = running; running = v;
    if (v && !was) requestAnimationFrame(loop);
  });
  return { repaint: () => { paint(); render(clock.getElapsedTime()); } };
}

/* ---------------------------------------------------------------------------
   2. Pista de voley
--------------------------------------------------------------------------- */
function initCourt() {
  const container = document.getElementById('court3d');
  if (!container) return;
  const renderer = makeRenderer(container);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 16 / 11, 0.1, 200);
  camera.position.set(15, 12.5, 17.5);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x556070, 1.5));
  const sun = new THREE.DirectionalLight(0xffffff, 2.4);
  sun.position.set(6, 14, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12 });
  scene.add(sun);

  const M = {
    floor: new THREE.MeshStandardMaterial({ roughness: 0.9 }),
    court: new THREE.MeshStandardMaterial({ roughness: 0.85 }),
    line: new THREE.MeshBasicMaterial(),
    post: new THREE.MeshStandardMaterial({ roughness: 0.5 }),
    net: new THREE.MeshBasicMaterial({ wireframe: true, transparent: true, opacity: 0.7 }),
    band: new THREE.MeshStandardMaterial({ roughness: 0.6 }),
  };

  // Suelo y pista reglamentaria (18 × 9 m)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(26, 17), M.floor);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const court = new THREE.Mesh(new THREE.PlaneGeometry(18, 9), M.court);
  court.rotation.x = -Math.PI / 2; court.position.y = 0.01;
  court.receiveShadow = true;
  scene.add(court);

  const addLine = (w, d, x, z) => {
    const l = new THREE.Mesh(new THREE.PlaneGeometry(w, d), M.line);
    l.rotation.x = -Math.PI / 2; l.position.set(x, 0.02, z);
    scene.add(l);
  };
  const T = 0.08;
  addLine(18, T, 0, 4.5); addLine(18, T, 0, -4.5);   // bandas
  addLine(T, 9, 9, 0); addLine(T, 9, -9, 0);         // fondos
  addLine(T, 9, 0, 0);                               // central
  addLine(T, 9, 3, 0); addLine(T, 9, -3, 0);         // ataque

  // Red
  const NET_TOP = 2.43;
  [-5, 5].forEach((z) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, NET_TOP + 0.2, 12), M.post);
    post.position.set(0, (NET_TOP + 0.2) / 2, z); post.castShadow = true;
    scene.add(post);
  });
  const net = new THREE.Mesh(new THREE.PlaneGeometry(10, 1, 40, 4), M.net);
  net.rotation.y = Math.PI / 2; net.position.set(0, NET_TOP - 0.5, 0);
  scene.add(net);
  const band = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.07, 10), M.band);
  band.position.set(0, NET_TOP, 0);
  scene.add(band);

  // Balón con gajos dibujados en un canvas
  function ballTexture(p) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 256;
    const g = c.getContext('2d');
    const cols = ['#' + p.cobalt.getHexString(), '#F4F1E6', '#F2C230'];
    for (let i = 0; i < 6; i++) {
      g.fillStyle = cols[i % 3];
      g.fillRect(0, (i * c.height) / 6, c.width, c.height / 6 + 1);
    }
    g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 3;
    for (let i = 1; i < 6; i++) {
      g.beginPath(); g.moveTo(0, (i * c.height) / 6); g.lineTo(c.width, (i * c.height) / 6); g.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
  const ballMat = new THREE.MeshStandardMaterial({ roughness: 0.45 });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.42, 40, 28), ballMat);
  ball.castShadow = true;
  scene.add(ball);

  function paint() {
    const p = palette();
    M.floor.color.copy(p.paper2);
    M.court.color.copy(p.paper).lerp(p.cobalt, 0.1);
    M.line.color.copy(p.ink);
    M.post.color.copy(p.ink);
    M.net.color.copy(p.ink);
    M.band.color.copy(p.paper).lerp(new THREE.Color('#ffffff'), 0.6);
    if (ballMat.map) ballMat.map.dispose();
    ballMat.map = ballTexture(p);
    ballMat.needsUpdate = true;
  }
  paint();

  // Trayectoria: parábolas alternas de un campo al otro, pasando por encima de la red
  const rand = (a, b) => a + Math.random() * (b - a);
  const target = (side) => new THREE.Vector3(side * rand(2, 7.5), 0.42, rand(-3.6, 3.6));
  let side = 1;
  let rally = { from: target(-1), to: target(1), peak: 5.2, dur: 1.7, t: 0, spike: false };

  function nextRally(spike = false) {
    side *= -1;
    const from = ball.position.clone();
    from.y = Math.max(from.y, 0.42);
    rally = {
      from, to: target(side),
      peak: spike ? NET_TOP + 1.2 : rand(4.2, 6),
      dur: spike ? 0.6 : rand(1.4, 1.9),
      t: 0, spike,
    };
  }

  function placeBall(dt) {
    rally.t = Math.min(1, rally.t + dt / rally.dur);
    const k = rally.t;
    const p = new THREE.Vector3().lerpVectors(rally.from, rally.to, k);
    const base = rally.from.y + (rally.to.y - rally.from.y) * k;
    p.y = base + 4 * (rally.peak - base) * k * (1 - k) * (rally.spike ? (1 - k * 0.6) : 1);
    ball.position.copy(p);
    ball.rotation.x += dt * (rally.spike ? 18 : 6);
    ball.rotation.z += dt * 3;
    if (rally.t >= 1) { touch(); nextRally(false); }
  }

  // Contador de toques
  const touchesEl = document.getElementById('touches');
  const scoreEl = touchesEl && touchesEl.parentElement;
  let touches = 0;
  function touch(hit = false) {
    touches++;
    if (touchesEl) touchesEl.textContent = touches;
    if (hit && scoreEl) {
      scoreEl.classList.add('is-hit');
      setTimeout(() => scoreEl.classList.remove('is-hit'), 500);
    }
  }

  // Controles: girar arrastrando, sin zoom ni desplazamiento
  const controls = new OrbitControls(camera, renderer.domElement);
  Object.assign(controls, {
    enableZoom: false, enablePan: false, enableDamping: true, dampingFactor: 0.08,
    autoRotate: !reduceMotion, autoRotateSpeed: 0.6,
    minPolarAngle: 0.35, maxPolarAngle: 1.3,
  });
  controls.target.set(0, 1, 0);
  renderer.domElement.style.touchAction = 'pan-y';

  // Tocar el balón = remate
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let downAt = null;
  renderer.domElement.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6) return;
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    // tolerancia generosa: vale con tocar cerca del balón
    const hit = ray.ray.distanceToPoint(ball.position) < 1.1;
    if (hit) { touch(true); nextRally(true); }
  });

  const clock = new THREE.Clock();
  let running = false;
  function loop() {
    if (!running) return;
    const dt = Math.min(clock.getDelta(), 0.05);
    if (!reduceMotion) placeBall(dt);
    controls.update();
    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  }

  if (reduceMotion) { rally.t = 0.5; placeBall(0); }
  const resize = () => { fit(renderer, camera, container); controls.update(); renderer.render(scene, camera); };
  new ResizeObserver(resize).observe(container);
  resize();

  container.classList.add('is-3d');
  whenVisible(container, (v) => {
    const was = running; running = v;
    if (v && !was) { clock.getDelta(); requestAnimationFrame(loop); }
  });
  return { repaint: () => { paint(); renderer.render(scene, camera); } };
}

if (THREE && hasWebGL()) {
  const scenes = [initHero(), initCourt()].filter(Boolean);
  // Recolorear si cambia el modo claro/oscuro del sistema
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    scenes.forEach((s) => s.repaint());
  });
}
