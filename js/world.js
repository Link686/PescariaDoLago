import * as THREE from 'three';

// ---------------------------------------------------------------
// Geometria do lago
// ---------------------------------------------------------------
// proporções do lago menor e raso, com água transparente
export const RX = 26, RZ = 21, MAX_DEPTH = 4.2;
export const DOCK = { x0: -1.4, x1: 1.4, z0: 13, z1: 24, y: 0.75 };
export const DEEP_SPOT = { x: -4, z: 2.5 };

export function rng(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shoreFactor(th) {
  return 1 + 0.08 * Math.sin(3 * th) + 0.05 * Math.sin(5 * th + 1.3);
}
export function pondN(x, z) {
  const ex = x / RX, ez = z / RZ;
  return Math.hypot(ex, ez) / shoreFactor(Math.atan2(ez, ex));
}
export function pointAt(theta, n) {
  const f = shoreFactor(theta);
  return { x: RX * n * f * Math.cos(theta), z: RZ * n * f * Math.sin(theta) };
}
function noise2(x, z) {
  return Math.sin(x * 0.13 + 1.7) * Math.cos(z * 0.11 - 0.4) * 0.6 +
    Math.sin(x * 0.31 - z * 0.27) * 0.3 +
    Math.sin(x * 0.07 + z * 0.05 + 2.1) * 0.8;
}
export function terrainHeight(x, z) {
  const n = pondN(x, z);
  if (n < 1) {
    const k = 1 - n * n;
    let d = 0.25 + (MAX_DEPTH - 0.25) * Math.pow(k, 1.35);
    d += noise2(x * 2.2, z * 2.2) * 0.3 * k;
    const hx = x - DEEP_SPOT.x, hz = z - DEEP_SPOT.z;
    d += 2.2 * Math.exp(-(hx * hx + hz * hz) / 22);
    return -d;
  }
  if (n < 1.08) { const t = (n - 1) / 0.08; return -0.3 + 0.75 * (t * t * (3 - 2 * t)); }
  const t = n - 1.08;
  // paredões de pedra na margem oposta à doca
  const th = Math.atan2(z / RZ, x / RX);
  const cliff = Math.max(0, Math.min(1, (-Math.sin(th) - 0.15) * 1.6)) * (0.75 + 0.25 * Math.sin(th * 5 + 1));
  const wall = cliff * 7.5 * Math.min(1, t / 0.13) * (1 - Math.max(0, Math.min(1, (t - 0.6) / 0.8)) * 0.2);
  return 0.45 + t * 3.5 + Math.max(0, noise2(x * 1.6, z * 1.6)) * t * 4 + t * t * 6 + wall;
}
export function waterDepth(x, z) { return Math.max(0, -terrainHeight(x, z)); }
export function onDock(x, z) { return x >= DOCK.x0 && x <= DOCK.x1 && z >= DOCK.z0 && z <= DOCK.z1; }
export function groundHeight(x, z) { return onDock(x, z) ? DOCK.y : Math.max(terrainHeight(x, z), -0.45); }
export function isWalkable(x, z) {
  if (onDock(x, z)) return true;
  if (Math.hypot(x - SHOP.x, z - SHOP.z) < 1.6) return false;
  // margem inteira + água rasa (até ~45 cm) para chegar mais perto dos peixes
  return terrainHeight(x, z) > -0.45 && pondN(x, z) < 2.3;
}

export const LILY_SPOTS = [pointAt(0.35, 0.74), pointAt(2.45, 0.72), pointAt(-2.2, 0.7), pointAt(1.95, 0.62)];
export const ROCK_SPOTS = [pointAt(0.95, 0.66), pointAt(-0.9, 0.7), pointAt(3.3, 0.6)];
export const SHOP = (() => { const p = pointAt(Math.PI / 2 - 0.13, 1.24); return { x: p.x, z: p.z }; })();
export const SUN_DIR = new THREE.Vector3(50, 60, 35).normalize();

// ---------------------------------------------------------------
function makeWaterNormals() {
  const S = 256;
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(S, S);
  const waves = [[3, 1, 0.5, 0], [1, 4, 0.35, 1], [-2, 3, 0.3, 2], [5, -2, 0.2, 3], [7, 5, 0.12, 4], [-6, 9, 0.1, 5], [11, -3, 0.08, 1.5], [-13, -7, 0.05, 0.7]];
  const H = (x, y) => {
    let h = 0;
    for (const [kx, ky, a, ph] of waves) h += a * Math.sin(2 * Math.PI * (kx * x + ky * y) / S + ph);
    return h;
  };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * 7, dy = (H(x, y + 1) - H(x, y - 1)) * 7;
    const l = Math.hypot(dx, dy, 1);
    const i = (y * S + x) * 4;
    img.data[i] = (-dx / l * 0.5 + 0.5) * 255;
    img.data[i + 1] = (-dy / l * 0.5 + 0.5) * 255;
    img.data[i + 2] = (1 / l * 0.5 + 0.5) * 255;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function signTexture(text) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 96;
  const c = cv.getContext('2d');
  c.fillStyle = '#6b4423'; c.fillRect(0, 0, 256, 96);
  c.strokeStyle = '#3d2412'; c.lineWidth = 8; c.strokeRect(4, 4, 248, 88);
  c.fillStyle = '#ffe9a8'; c.font = 'bold 54px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(text, 128, 52);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ---------------------------------------------------------------
export function buildWorld(scene, renderer) {
  const rand = rng(1234);
  const col = new THREE.Color();

  // Céu
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new THREE.Color(0x3d7fd6) }, mid: { value: new THREE.Color(0xa9d3f0) },
      bottom: { value: new THREE.Color(0xdfe9e4) }, sunDir: { value: SUN_DIR.clone() },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; uniform vec3 sunDir; varying vec3 vDir;
      void main(){ vec3 d = normalize(vDir); float h = d.y;
        vec3 c = h > 0.0 ? mix(mid, top, pow(h, 0.6)) : mix(mid, bottom, min(1.0, -h*4.0));
        float s = max(0.0, dot(d, sunDir));
        c += vec3(1.0,0.9,0.7)*pow(s, 400.0)*3.0 + vec3(1.0,0.85,0.6)*pow(s, 10.0)*0.25;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(450, 32, 16), skyMat);
  scene.add(sky);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene(); envScene.add(sky.clone());
  scene.environment = pmrem.fromScene(envScene, 0.02).texture;
  scene.environmentIntensity = 0.7;

  // Luzes
  scene.add(new THREE.HemisphereLight(0xcfe8ff, 0x4a5a2a, 0.9));
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.3);
  sun.position.copy(SUN_DIR).multiplyScalar(100);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -75, right: 75, top: 75, bottom: -75, near: 1, far: 260 });
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.05;
  scene.add(sun); scene.add(sun.target);
  scene.fog = new THREE.Fog(0xc9dde6, 70, 260);

  // Terreno
  const tGeo = new THREE.PlaneGeometry(320, 320, 200, 200);
  tGeo.rotateX(-Math.PI / 2);
  const pos = tGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = terrainHeight(x, z);
    pos.setY(i, h);
    if (h < -0.25) { const k = Math.min(1, -h / 5), v = 0.5 + 0.5 * Math.sin(x * 0.9) * Math.cos(z * 0.8); col.setRGB(0.58 - 0.26 * k - 0.05 * v, 0.56 - 0.16 * k + 0.02 * v, 0.38 - 0.1 * k - 0.04 * v, THREE.SRGBColorSpace); }
    else if (h < 0.55) col.setRGB(0.74, 0.67, 0.48, THREE.SRGBColorSpace);
    else {
      const v = 0.5 + 0.5 * Math.sin(x * 0.3) * Math.cos(z * 0.27);
      const hh = Math.min(1, (h - 0.55) / 14);
      col.setRGB(0.30 + 0.08 * v - 0.08 * hh, 0.52 + 0.08 * v - 0.12 * hh, 0.20 + 0.03 * v - 0.04 * hh, THREE.SRGBColorSpace);
    }
    colors[i * 3] = col.r; colors[i * 3 + 1] = col.g; colors[i * 3 + 2] = col.b;
  }
  tGeo.computeVertexNormals();
  // encostas íngremes viram rocha
  const nrm = tGeo.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    const ny = nrm.getY(i), h = pos.getY(i);
    if (ny < 0.72 && h > 0.3) {
      const v = 0.5 + 0.5 * Math.sin(pos.getX(i) * 1.7 + h * 2.3);
      col.setRGB(0.42 + 0.1 * v, 0.40 + 0.08 * v, 0.36 + 0.06 * v, THREE.SRGBColorSpace);
      const r = Math.min(1, (0.72 - ny) * 6);
      colors[i * 3] += (col.r - colors[i * 3]) * r; colors[i * 3 + 1] += (col.g - colors[i * 3 + 1]) * r; colors[i * 3 + 2] += (col.b - colors[i * 3 + 2]) * r;
    }
  }
  tGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const terrain = new THREE.Mesh(tGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  terrain.receiveShadow = true;
  scene.add(terrain);

  // Água
  const normalTex = makeWaterNormals();
  normalTex.repeat.set(10, 8);
  const wGeo = new THREE.PlaneGeometry(RX * 2.7, RZ * 2.7, 1, 1);
  wGeo.rotateX(-Math.PI / 2);
  const wMat = new THREE.MeshPhysicalMaterial({
    color: 0x4aa39a, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.34,
    normalMap: normalTex, normalScale: new THREE.Vector2(0.25, 0.25), depthWrite: false,
  });
  const water = new THREE.Mesh(wGeo, wMat);
  water.receiveShadow = true;
  water.renderOrder = 1;
  scene.add(water);

  // Doca
  const wood = new THREE.MeshStandardMaterial({ color: 0x8a6236, roughness: 0.9 });
  const darkWood = new THREE.MeshStandardMaterial({ color: 0x5e4024, roughness: 0.95 });
  const planks = [];
  for (let z = DOCK.z0 + 0.2; z < DOCK.z1; z += 0.42) planks.push(z);
  const plankMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(DOCK.x1 - DOCK.x0, 0.08, 0.38), wood, planks.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s3 = new THREE.Vector3(), p3 = new THREE.Vector3();
  planks.forEach((z, i) => {
    q.setFromEuler(new THREE.Euler(0, (rand() - 0.5) * 0.02, 0));
    m4.compose(p3.set(0, DOCK.y - 0.04, z), q, s3.set(1, 1, 1));
    plankMesh.setMatrixAt(i, m4);
  });
  plankMesh.castShadow = true; plankMesh.receiveShadow = true;
  scene.add(plankMesh);
  for (let z = DOCK.z0 + 0.3; z <= DOCK.z1; z += 3) {
    for (const x of [DOCK.x0 + 0.12, DOCK.x1 - 0.12]) {
      const bottom = terrainHeight(x, z) - 0.3, top = DOCK.y + (z < DOCK.z0 + 1 ? 0.5 : 0);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, top - bottom, 8), darkWood);
      post.position.set(x, (top + bottom) / 2, z);
      post.castShadow = true;
      scene.add(post);
    }
  }

  // Loja
  const shop = new THREE.Group();
  shop.position.set(SHOP.x, terrainHeight(SHOP.x, SHOP.z), SHOP.z);
  shop.rotation.y = Math.atan2(-SHOP.x, -SHOP.z) + Math.PI * 0; // de frente para o lago
  const counter = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.0, 1.0), wood);
  counter.position.y = 0.5; counter.castShadow = true; shop.add(counter);
  for (const x of [-1.2, 1.2]) for (const z of [-0.4, 0.9]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.6, 6), darkWood);
    p.position.set(x, 1.3, z); p.castShadow = true; shop.add(p);
  }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.12, 2.0), new THREE.MeshStandardMaterial({ color: 0xb8423a, roughness: 0.8 }));
  roof.position.set(0, 2.65, 0.25); roof.rotation.x = -0.15; roof.castShadow = true; shop.add(roof);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.66), new THREE.MeshStandardMaterial({ map: signTexture('LOJA'), roughness: 0.8 }));
  sign.position.set(0, 2.25, 0.62); shop.add(sign);
  const sign2 = sign.clone(); sign2.position.z = 0.58; sign2.rotation.y = Math.PI; shop.add(sign2);
  // varas expostas
  for (let i = 0; i < 4; i++) {
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.025, 2.2, 5), new THREE.MeshStandardMaterial({ color: [0x9b7b3c, 0x2b4f7a, 0x222222, 0x8a1d1d][i] }));
    r.position.set(-0.9 + i * 0.6, 1.6, -0.3); r.rotation.x = -0.15; shop.add(r);
  }
  scene.add(shop);

  // Árvores
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.3, 1, 6); trunkGeo.translate(0, 0.5, 0);
  const coneGeo = new THREE.ConeGeometry(1, 1, 7); coneGeo.translate(0, 0.5, 0);
  const roundGeo = new THREE.IcosahedronGeometry(1, 1);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5b3b22, roughness: 1 });
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x2f5b2c, roughness: 0.95, flatShading: true });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x4f7f32, roughness: 0.95, flatShading: true });
  const trees = [];
  for (let i = 0; i < 220 && trees.length < 150; i++) {
    const th = rand() * Math.PI * 2, n = 1.22 + rand() * 1.5;
    const p = pointAt(th, n);
    if (Math.abs(p.x) < 5 && p.z > 16) continue;
    if (Math.hypot(p.x - SHOP.x, p.z - SHOP.z) < 6) continue;
    trees.push({ x: p.x, z: p.z, y: terrainHeight(p.x, p.z), s: 0.8 + rand() * 0.9, pine: rand() < 0.6, r: rand() * 6 });
  }
  const pines = trees.filter(t => t.pine), rounds = trees.filter(t => !t.pine);
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, trees.length);
  const cones = new THREE.InstancedMesh(coneGeo, pineMat, pines.length * 3);
  const balls = new THREE.InstancedMesh(roundGeo, leafMat, rounds.length * 2);
  trees.forEach((t, i) => {
    const th = t.pine ? 2.2 : 2.8;
    m4.compose(p3.set(t.x, t.y - 0.1, t.z), q.identity(), s3.set(t.s, th * t.s, t.s));
    trunks.setMatrixAt(i, m4);
  });
  pines.forEach((t, i) => {
    for (let k = 0; k < 3; k++) {
      const w = (2.2 - k * 0.55) * t.s, h = (2.6 - k * 0.4) * t.s;
      m4.compose(p3.set(t.x, t.y + (1.6 + k * 1.3) * t.s, t.z), q.setFromEuler(new THREE.Euler(0, t.r + k, 0)), s3.set(w, h, w));
      cones.setMatrixAt(i * 3 + k, m4);
    }
  });
  rounds.forEach((t, i) => {
    for (let k = 0; k < 2; k++) {
      const w = (1.8 - k * 0.5) * t.s;
      m4.compose(p3.set(t.x + k * 0.5 * t.s, t.y + (3.2 + k * 1.0) * t.s, t.z - k * 0.3 * t.s), q.setFromEuler(new THREE.Euler(t.r, t.r, 0)), s3.set(w, w * 0.85, w));
      balls.setMatrixAt(i * 2 + k, m4);
    }
  });
  for (const im of [trunks, cones, balls]) { im.castShadow = true; im.receiveShadow = true; scene.add(im); }

  // Juncos na margem
  const reedGeo = new THREE.BoxGeometry(0.04, 1, 0.04); reedGeo.translate(0, 0.5, 0);
  const reeds = [];
  for (let c = 0; c < 14; c++) {
    const th = rand() * Math.PI * 2;
    const cp = pointAt(th, 1);
    if (Math.abs(cp.x) < 5 && cp.z > 0) continue;
    for (let k = 0; k < 30; k++) {
      const p = pointAt(th + (rand() - 0.5) * 0.12, 0.95 + rand() * 0.1);
      reeds.push({ x: p.x, z: p.z, y: terrainHeight(p.x, p.z), h: 0.9 + rand() * 1.0, rx: (rand() - 0.5) * 0.25, rz: (rand() - 0.5) * 0.25 });
    }
  }
  const reedMesh = new THREE.InstancedMesh(reedGeo, new THREE.MeshStandardMaterial({ color: 0x6f8a3a, roughness: 0.9 }), reeds.length);
  reeds.forEach((r, i) => { m4.compose(p3.set(r.x, r.y, r.z), q.setFromEuler(new THREE.Euler(r.rx, 0, r.rz)), s3.set(1, r.h, 1)); reedMesh.setMatrixAt(i, m4); });
  reedMesh.castShadow = true;
  scene.add(reedMesh);

  // Vitórias-régias
  const padGeo = new THREE.CircleGeometry(1, 18, 0.35, Math.PI * 2 - 0.5); padGeo.rotateX(-Math.PI / 2);
  const pads = [];
  for (const s of LILY_SPOTS) for (let k = 0; k < 26; k++) {
    const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * 4;
    const x = s.x + Math.cos(a) * r, z = s.z + Math.sin(a) * r;
    if (waterDepth(x, z) < 0.3) continue;
    pads.push({ x, z, s: 0.3 + rand() * 0.45, r: rand() * 7, flower: rand() < 0.12 });
  }
  const padMesh = new THREE.InstancedMesh(padGeo, new THREE.MeshStandardMaterial({ color: 0x3f7d2c, roughness: 0.7, side: THREE.DoubleSide }), pads.length);
  pads.forEach((p, i) => { m4.compose(p3.set(p.x, 0.025, p.z), q.setFromEuler(new THREE.Euler(0, p.r, 0)), s3.set(p.s, 1, p.s)); padMesh.setMatrixAt(i, m4); });
  padMesh.renderOrder = 2;
  scene.add(padMesh);
  const flowers = pads.filter(p => p.flower);
  const flowerMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.13, 0), new THREE.MeshStandardMaterial({ color: 0xf1a6c8, roughness: 0.6, flatShading: true }), Math.max(1, flowers.length));
  flowers.forEach((p, i) => { m4.compose(p3.set(p.x + 0.1, 0.08, p.z), q.identity(), s3.set(1, 0.6, 1)); flowerMesh.setMatrixAt(i, m4); });
  scene.add(flowerMesh);

  // Pedras
  const rocks = [];
  for (const s of ROCK_SPOTS) for (let k = 0; k < 9; k++) {
    const a = rand() * Math.PI * 2, r = rand() * 3;
    const x = s.x + Math.cos(a) * r, z = s.z + Math.sin(a) * r;
    rocks.push({ x, z, y: terrainHeight(x, z), s: 0.6 + rand() * 1.3, r: rand() * 6 });
  }
  for (let k = 0; k < 40; k++) {
    const p = pointAt(rand() * Math.PI * 2, 1.02 + rand() * 0.25);
    if (Math.abs(p.x) < 4 && p.z > 0) continue;
    rocks.push({ x: p.x, z: p.z, y: terrainHeight(p.x, p.z), s: 0.3 + rand() * 0.6, r: rand() * 6 });
  }
  const rockMesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0x8a8a82, roughness: 0.9, flatShading: true }), rocks.length);
  rocks.forEach((r, i) => { m4.compose(p3.set(r.x, r.y + r.s * 0.35, r.z), q.setFromEuler(new THREE.Euler(r.r, r.r * 2, 0)), s3.set(r.s, r.s * 0.75, r.s)); rockMesh.setMatrixAt(i, m4); });
  rockMesh.castShadow = true; rockMesh.receiveShadow = true;
  scene.add(rockMesh);

  // Troncos submersos
  for (const s of ROCK_SPOTS.slice(0, 2)) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.35, 6, 8), darkWood);
    log.rotation.set(Math.PI / 2, 0, rand() * 3);
    log.position.set(s.x + 5, -waterDepth(s.x + 5, s.z) * 0.6, s.z - 2);
    scene.add(log);
  }

  // Plantas no fundo (aparecem pela água transparente)
  const weedGeo = new THREE.ConeGeometry(0.05, 1, 3); weedGeo.translate(0, 0.5, 0);
  const weeds = [];
  for (let k = 0; k < 4000 && weeds.length < 1400; k++) {
    const p = pointAt(rand() * Math.PI * 2, Math.sqrt(rand()) * 0.97);
    const d = waterDepth(p.x, p.z);
    if (d < 0.35 || d > 3.2 || onDock(p.x, p.z)) continue;
    if (Math.sin(p.x * 0.45) * Math.cos(p.z * 0.5) + rand() * 0.6 < 0.25) continue; // em moitas
    for (let j = 0; j < 4; j++) weeds.push({ x: p.x + (rand() - 0.5) * 0.5, z: p.z + (rand() - 0.5) * 0.5, y: -d, h: 0.18 + rand() * Math.min(0.7, d * 0.3), rx: (rand() - 0.5) * 0.5, rz: (rand() - 0.5) * 0.5 });
  }
  const weedMesh = new THREE.InstancedMesh(weedGeo, new THREE.MeshStandardMaterial({ color: 0x5f7f34, roughness: 0.9, flatShading: true }), weeds.length);
  weeds.forEach((w, i) => { m4.compose(p3.set(w.x, w.y, w.z), q.setFromEuler(new THREE.Euler(w.rx, rand() * 6, w.rz)), s3.set(1, w.h, 1)); weedMesh.setMatrixAt(i, m4); });
  const wc = new THREE.Color();
  weeds.forEach((w, i) => { wc.setHSL(0.21 + rand() * 0.06, 0.4, 0.2 + rand() * 0.1); weedMesh.setColorAt(i, wc); });
  scene.add(weedMesh);
  // grande laje de pedra submersa no meio do lago
  const slabMat = new THREE.MeshStandardMaterial({ color: 0x6e675c, roughness: 0.95, flatShading: true });
  const slabs = [[4, -3, 4.2, 1.6, 2.6, 0.4], [6.5, -1.2, 2.6, 1.2, 1.8, 1.3], [2, -4.8, 2.2, 1.0, 1.6, 2.1]];
  for (const [x, z, sx, sy, sz, r] of slabs) {
    const sl = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), slabMat);
    const d = waterDepth(x, z);
    sl.scale.set(sx, sy, sz); sl.rotation.set(0.1, r, 0.05);
    sl.position.set(x, -d + sy * 0.55 - 0.1, z);
    sl.receiveShadow = true; scene.add(sl);
  }

  // Nuvens
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, emissive: 0x888888, flatShading: true });
  const cloudGeo = new THREE.IcosahedronGeometry(1, 1);
  const clouds = new THREE.Group();
  for (let c = 0; c < 12; c++) {
    const g = new THREE.Group();
    const a = rand() * Math.PI * 2, r = 120 + rand() * 150;
    g.position.set(Math.cos(a) * r, 55 + rand() * 35, Math.sin(a) * r);
    for (let k = 0; k < 5; k++) {
      const m = new THREE.Mesh(cloudGeo, cloudMat);
      m.position.set((k - 2) * 6 + rand() * 3, rand() * 3, rand() * 5);
      m.scale.set(7 + rand() * 4, 3.5 + rand() * 2, 5 + rand() * 3);
      g.add(m);
    }
    clouds.add(g);
  }
  scene.add(clouds);

  return {
    water,
    update(dt) {
      normalTex.offset.x += dt * 0.012;
      normalTex.offset.y += dt * 0.007;
      clouds.rotation.y += dt * 0.002;
    },
  };
}
