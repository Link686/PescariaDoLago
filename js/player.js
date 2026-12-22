import * as THREE from 'three';
import { toon, toonMap, ink, G, INK, outlineMat, GRAD_SOFT } from './toon.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Os quatro pescadores (estilo chibi com contorno).
export const CHARACTERS = [
  { hair: 'spiky', hairColor: 0x1f1915, skin: 0xe6b087, top: 'tank', topColor: 0x232326, bottom: 'cargo', bottomColor: 0xe6dfcc, flip: 0x232326, face: 'grin', build: 1.0 },
  { hair: 'messy', hairColor: 0x1f1915, skin: 0xf2caa6, top: 'shirt', topColor: 0xf2efe8, bottom: 'cargo', bottomColor: 0x3d4c6c, flip: 0x2e5291, face: 'smile', glasses: true, build: 1.14 },
  { hair: 'bun', hairColor: 0x1c1613, skin: 0xc0845a, top: 'tee', topColor: 0x232326, bottom: 'jeans', bottomColor: 0x4f71a6, flip: 0xe9b43a, face: 'smirk', build: 0.97 },
  { hair: 'shaggy', hairColor: 0xe9c66a, skin: 0xf1caa4, top: 'jersey', topColor: 0x3b84d4, accent: 0x5bbf58, bottom: 'shorts', bottomColor: 0x3b84d4, flip: 0x6cbf47, face: 'smirk', build: 0.97 },
];

const HEAD_R = 0.34;
const DOWN = new THREE.Vector3(0, -1, 0);
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _p = new THREE.Vector3();
const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _qp = new THREE.Quaternion();
const _ax = new THREE.Vector3(), _ay = new THREE.Vector3(), _az = new THREE.Vector3(), _t = new THREE.Vector3(), _pole = new THREE.Vector3();

// ------------------------------------------------------------------ rosto (textura desenhada)
function faceTexture(c) {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512;
  const x = cv.getContext('2d');
  x.fillStyle = '#' + c.skin.toString(16).padStart(6, '0'); x.fillRect(0, 0, 1024, 512);
  const X = 256, ink = '#1c1410';
  // bochechas
  x.fillStyle = 'rgba(235,115,100,0.32)';
  for (const s of [-1, 1]) { x.beginPath(); x.ellipse(X + s * 82, 300, 20, 10, 0, 0, Math.PI * 2); x.fill(); }
  // olhos grandes
  for (const s of [-1, 1]) {
    const ex = X + s * 55, ey = 262;
    x.fillStyle = ink; x.beginPath(); x.ellipse(ex, ey, 21, 30, 0, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#fff'; x.beginPath(); x.arc(ex - 6, ey - 12, 7.5, 0, Math.PI * 2); x.fill();
    x.beginPath(); x.arc(ex + 7, ey + 11, 3.5, 0, Math.PI * 2); x.fill();
    // pálpebra / cílio
    x.strokeStyle = ink; x.lineWidth = 8; x.lineCap = 'round';
    x.beginPath(); x.moveTo(ex - s * 26, ey - 22); x.quadraticCurveTo(ex, ey - 40, ex + s * 28, ey - 20); x.stroke();
  }
  // sobrancelhas grossas (olhar determinado)
  x.lineWidth = 11; x.lineCap = 'round'; x.strokeStyle = '#' + (c.hair === 'shaggy' ? 0x8a6a2a : 0x1c1410).toString(16).padStart(6, '0');
  const tilt = c.face === 'smile' ? 2 : 14;
  for (const s of [-1, 1]) { x.beginPath(); x.moveTo(X + s * 30, 220 + tilt * 0.6); x.lineTo(X + s * 84, 214 - tilt * 0.6); x.stroke(); }
  // boca
  x.strokeStyle = ink; x.lineWidth = 6;
  if (c.face === 'grin') {
    x.beginPath(); x.moveTo(X - 40, 310); x.quadraticCurveTo(X, 318, X + 40, 310); x.quadraticCurveTo(X, 362, X - 40, 310); x.closePath();
    x.fillStyle = '#fff'; x.fill(); x.stroke();
    x.lineWidth = 3; x.beginPath(); x.moveTo(X - 34, 322); x.quadraticCurveTo(X, 330, X + 34, 322); x.stroke();
  } else if (c.face === 'smile') {
    x.beginPath(); x.moveTo(X - 22, 318); x.quadraticCurveTo(X, 334, X + 22, 316); x.stroke();
  } else {
    x.beginPath(); x.moveTo(X - 20, 322); x.quadraticCurveTo(X + 2, 332, X + 24, 314); x.stroke();
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

function numberTexture(n) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const x = cv.getContext('2d');
  x.font = 'bold 104px Arial Black, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.lineWidth = 10; x.strokeStyle = '#1c1410'; x.strokeText(n, 64, 70);
  x.fillStyle = '#ffffff'; x.fillText(n, 64, 70);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

const dirAt = (t, az) => new THREE.Vector3(Math.sin(t) * Math.sin(az), Math.cos(t), Math.sin(t) * Math.cos(az));

// ------------------------------------------------------------------ cabelo
function buildHair(head, c) {
  const M = toon(c.hairColor), r = HEAD_R;
  const cap = (scale, thetaLen, tilt) => {
    const g = new THREE.SphereGeometry(r * scale, 26, 14, 0, Math.PI * 2, 0, thetaLen);
    ink(head, g, M, { rx: tilt, ow: 0.014 });
  };
  const spike = (pos, point, len, rad, flat = 1) => {
    const g = new THREE.ConeGeometry(rad, len, 6); g.translate(0, len / 2, 0);
    const m = ink(head, g, M, { ow: 0.012 });
    m.position.copy(pos);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), point.clone().normalize());
    m.scale.set(1, 1, flat);
  };
  const on = (t, az, k = 0.92) => dirAt(t, az).multiplyScalar(r * k);
  if (c.hair === 'spiky') {
    cap(1.06, Math.PI * 0.46, -0.32);
    const S = [[0.1, 0, .34], [0.45, 0.45, .34], [0.45, -0.45, .34], [0.5, 1.25, .32], [0.5, -1.25, .32], [0.6, 2.0, .32], [0.6, -2.0, .32],
      [0.6, 2.8, .32], [0.95, 1.7, .26], [0.95, -1.7, .26], [1.05, 2.45, .25], [1.05, -2.45, .25], [1.15, 3.14, .25], [0.3, 0.95, .3],
      [0.3, -0.95, .3], [0.28, 3.0, .32], [0.78, 0.55, .2], [0.78, -0.55, .2], [0.85, 0.05, .18]];
    for (const [t, az, l] of S) spike(on(t, az), dirAt(t * 1.12, az), l, 0.1);
  } else if (c.hair === 'messy') {
    cap(1.08, Math.PI * 0.5, -0.24);
    const S = [[0.2, 0.3, .2], [0.25, -0.6, .2], [0.5, 1.4, .2], [0.5, -1.5, .2], [0.55, 2.3, .22], [0.55, -2.3, .22], [0.4, 3.0, .22], [0.9, 2.0, .18], [0.9, -2.0, .18], [1.1, 2.8, .18]];
    for (const [t, az, l] of S) spike(on(t, az), dirAt(t * 1.2, az), l, 0.095);
    for (const az of [-0.75, -0.38, 0, 0.38, 0.75]) spike(on(0.72, az, 1.0), dirAt(2.2, az * 0.6), 0.17, 0.075, 0.6);
    for (const s of [-1, 1]) spike(on(1.35, s * 1.45, 0.98), dirAt(2.6, s * 1.5), 0.14, 0.06, 0.6);
  } else if (c.hair === 'bun') {
    cap(1.05, Math.PI * 0.52, -0.2);
    const bun = ink(head, G.sphere(0.155), M, { x: 0, y: r * 1.08, z: -0.07, ow: 0.014 });
    ink(head, new THREE.TorusGeometry(0.1, 0.03, 6, 14), M, { y: r * 0.92, z: -0.05, rx: Math.PI / 2 - 0.2, ow: 0.01 });
    bun.scale.set(1, 0.9, 1);
    ink(head, G.capsule(0.13, 0.32), M, { y: -0.15, z: -0.17, sx: 2.05, sz: 0.8, ow: 0.014 });
    for (const s of [-1, 1]) {
      ink(head, G.capsule(0.032, 0.3, 6), M, { x: s * 0.29, y: -0.16, z: 0.09, rz: s * 0.08, ow: 0.01 });
      ink(head, G.capsule(0.022, 0.2, 6), M, { x: s * 0.27, y: -0.05, z: 0.21, rz: s * 0.18, rx: -0.15, ow: 0.008 });
    }
  } else if (c.hair === 'shaggy') {
    cap(1.11, Math.PI * 0.52, -0.22);
    for (let az = -2.9; az <= 2.95; az += 0.42) {
      if (Math.abs(az) < 0.95) continue;
      spike(on(1.15, az, 1.02), dirAt(2.0, az), 0.3, 0.12, 0.55);
    }
    for (const az of [-0.72, -0.36, 0, 0.36, 0.72]) spike(on(0.62, az, 1.06), dirAt(2.25, az * 0.75), 0.24, 0.1, 0.5);
    for (const [t, az] of [[0.25, 2.6], [0.35, -2.2], [0.15, 0.6], [0.4, 1.4]]) spike(on(t, az), dirAt(t + 0.9, az), 0.22, 0.1, 0.7);
  }
}

function buildGlasses(head) {
  const M = toon(0x1c1410);
  for (const s of [-1, 1]) {
    ink(head, new THREE.TorusGeometry(0.088, 0.014, 6, 4), M, { x: s * 0.118, y: -0.02, z: 0.345, rz: Math.PI / 4, ow: 0, sx: 1.12 });
    ink(head, new THREE.BoxGeometry(0.018, 0.018, 0.32), M, { x: s * 0.235, y: 0.0, z: 0.19, ow: 0 });
  }
  ink(head, new THREE.BoxGeometry(0.06, 0.016, 0.016), M, { y: -0.005, z: 0.36, ow: 0 });
}

// ------------------------------------------------------------------ modelo
export class PlayerModel {
  constructor(scene, ch = CHARACTERS[0]) {
    this.scene = scene; this.ch = ch;
    const g = this.group = new THREE.Group();
    const skin = toon(ch.skin), topM = toon(ch.topColor), botM = toon(ch.bottomColor), flipM = toon(ch.flip);
    const b = ch.build || 1;

    // ---- pernas
    this.root = new THREE.Group(); this.root.position.y = 0.62; g.add(this.root);
    ink(this.root, G.sphere(0.2), botM, { y: 0.02, sx: 1.08 * b, sy: 0.62, sz: 0.82 * b });
    this.legs = [];
    for (const s of [1, -1]) {
      const hip = new THREE.Group(); hip.position.set(s * 0.1 * b, 0, 0); this.root.add(hip);
      ink(hip, G.capsule(0.066, 0.18), skin, { y: -0.13 });
      if (ch.bottom === 'cargo') {
        ink(hip, G.capsule(0.095 * b, 0.1), botM, { y: -0.09 });
        ink(hip, new THREE.BoxGeometry(0.03, 0.07, 0.08), toon(new THREE.Color(ch.bottomColor).multiplyScalar(0.85).getHex()), { x: s * 0.095 * b, y: -0.12, ow: 0.006 });
      } else if (ch.bottom === 'jeans') ink(hip, G.capsule(0.09 * b, 0.12), botM, { y: -0.12 });
      else ink(hip, G.capsule(0.092 * b, 0.05), botM, { y: -0.06 });
      const knee = new THREE.Group(); knee.position.y = -0.26; hip.add(knee);
      if (ch.bottom === 'jeans') {
        ink(knee, G.capsule(0.085, 0.16), botM, { y: -0.11 });
        ink(knee, G.cyl(0.085, 0.1, 0.07, 12), botM, { y: -0.2, ow: 0.008 });
      } else ink(knee, G.capsule(0.058, 0.2), skin, { y: -0.12 });
      const foot = new THREE.Group(); foot.position.y = -0.26; knee.add(foot);
      ink(foot, G.capsule(0.046, 0.09), skin, { y: -0.045, z: 0.045, rx: Math.PI / 2, sy: 1, sx: 1.1 });
      ink(foot, G.capsule(0.055, 0.12), flipM, { y: -0.083, z: 0.05, rx: Math.PI / 2, sz: 0.32, sx: 1.12, ow: 0.008 });
      ink(foot, new THREE.TorusGeometry(0.04, 0.009, 5, 12, Math.PI), flipM, { y: -0.075, z: 0.07, rx: -0.3, ow: 0.005 });
      this.legs.push({ hip, knee, foot });
    }

    // ---- tronco
    this.torso = new THREE.Group(); this.root.add(this.torso);
    const tlen = ch.top === 'shirt' ? 0.24 : 0.2;
    ink(this.torso, G.capsule(0.2, tlen, 16), topM, { y: 0.26, sx: 1.05 * b, sy: 0.76, sz: 0.8 * b });
    const front = 0.2 * 0.8 * b + 0.004;
    if (ch.top === 'shirt') {
      for (const s of [-1, 1]) ink(this.torso, new THREE.BoxGeometry(0.09, 0.016, 0.07), topM, { x: s * 0.06, y: 0.47, z: front - 0.02, rz: s * 0.5, rx: 0.5, ow: 0.007 });
      for (const y of [0.37, 0.28, 0.19, 0.1]) ink(this.torso, G.sphere(0.012, 6, 4), toon(0xb9b4aa), { y, z: front + 0.003, ow: 0 });
      ink(this.torso, new THREE.BoxGeometry(0.075, 0.07, 0.012), topM, { x: 0.085 * b, y: 0.33, z: front - 0.004, ow: 0.006 });
    }
    if (ch.top === 'jersey') {
      for (const s of [-1, 1]) ink(this.torso, G.capsule(0.03, 0.22, 6), toon(ch.accent), { x: s * 0.205 * b, y: 0.25, ow: 0.006 });
      const num = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.13), new THREE.MeshBasicMaterial({ map: numberTexture('7'), transparent: true, alphaTest: 0.3 }));
      num.position.set(0, 0.29, front + 0.012); this.torso.add(num);
      ink(this.torso, new THREE.TorusGeometry(0.06, 0.014, 4, 16, Math.PI), toon(ch.accent), { y: 0.48, z: 0.07, rx: Math.PI / 2 + 0.4, rz: Math.PI, ow: 0.005 });
    }
    ink(this.torso, G.cyl(0.07, 0.08, 0.1, 10), skin, { y: 0.5, ow: 0.008 });

    // ---- cabeça
    this.head = new THREE.Group(); this.head.position.y = 0.82; this.torso.add(this.head);
    const headGeo = new THREE.SphereGeometry(HEAD_R, 40, 24);
    ink(this.head, headGeo, toonMap(faceTexture(ch)), { sx: 1.04, sy: 0.96, ow: 0.016 });
    for (const s of [-1, 1]) ink(this.head, G.sphere(0.07, 10, 8), skin, { x: s * HEAD_R * 0.98, y: -0.04, z: 0.0, sx: 0.55, ow: 0.01 });
    buildHair(this.head, ch);
    if (ch.glasses) buildGlasses(this.head);

    // ---- braços (resolvidos por IK até a vara / carretel)
    this.arms = [];
    for (const s of [-1, 1]) { // -1 = direito (-x), +1 = esquerdo
      const sh = new THREE.Group(); sh.position.set(s * 0.235 * b, 0.4, 0); this.torso.add(sh);
      ink(sh, G.capsule(0.06, 0.14), skin, { y: -0.1 });
      if (ch.top !== 'tank') {
        ink(sh, G.capsule(0.08, 0.06), topM, { y: -0.05 });
        if (ch.top === 'jersey') ink(sh, G.cyl(0.082, 0.085, 0.03, 12), toon(ch.accent), { y: -0.11, ow: 0.005 });
      }
      const el = new THREE.Group(); el.position.y = -0.2; sh.add(el);
      ink(el, G.capsule(0.054, 0.13), skin, { y: -0.09 });
      ink(el, G.sphere(0.072, 12, 10), skin, { y: -0.2 });
      this.arms.push({ sh, el, s, a: 0.2, b: 0.2 });
    }

    // ---- vara com carretel
    this.rodRoot = new THREE.Group(); this.rodRoot.rotation.order = 'YXZ';
    g.add(this.rodRoot);
    const cork = toon(0xc99a5e), dark = toon(0x2b2b30), metal = toon(0xb9c2c9);
    const grip = G.cyl(0.026, 0.024, 0.3, 10); grip.rotateX(Math.PI / 2);
    ink(this.rodRoot, grip, cork, { z: -0.06, ow: 0.008 });
    const butt = G.sphere(0.03, 10, 8); ink(this.rodRoot, butt, dark, { z: -0.21, ow: 0.008 });
    const seat = G.cyl(0.03, 0.03, 0.08, 10); seat.rotateX(Math.PI / 2);
    ink(this.rodRoot, seat, dark, { z: 0.12, ow: 0.008 });
    // carretel embaixo da vara
    const reel = this.reel = new THREE.Group(); reel.position.set(0, -0.07, 0.09); this.rodRoot.add(reel);
    ink(reel, new THREE.BoxGeometry(0.015, 0.06, 0.03), dark, { y: 0.035, ow: 0.005 });
    const body = G.cyl(0.042, 0.042, 0.07, 14); body.rotateX(Math.PI / 2);
    ink(reel, body, metal, { ow: 0.007 });
    const spool = G.cyl(0.036, 0.036, 0.03, 14); spool.rotateX(Math.PI / 2);
    this.spoolMat = toon(0xd65a3a, { unique: true });
    ink(reel, spool, this.spoolMat, { z: 0.045, ow: 0.006 });
    this.crank = new THREE.Group(); this.crank.position.set(0.05, 0, 0); reel.add(this.crank);
    ink(this.crank, new THREE.BoxGeometry(0.012, 0.075, 0.014), dark, { y: -0.035, ow: 0.004 });
    this.knob = ink(this.crank, G.cyl(0.014, 0.014, 0.035, 8), toon(0xf0ead8), { x: 0.018, y: -0.07, rz: Math.PI / 2, ow: 0.005 });
    // vara em segmentos que envergam
    this.rodMat = toon(0x9b7b3c, { unique: true });
    this.segs = [];
    let parent = this.rodRoot; const N = 7, segLen = 0.4;
    for (let i = 0; i < N; i++) {
      const sg = new THREE.Group(); sg.position.z = i === 0 ? 0.16 : segLen; parent.add(sg);
      const r0 = 0.02 * (1 - i / N) + 0.005, r1 = 0.02 * (1 - (i + 1) / N) + 0.005;
      const geo = G.cyl(r1, r0, segLen, 7); geo.rotateX(Math.PI / 2); geo.translate(0, 0, segLen / 2);
      ink(sg, geo, this.rodMat, { ow: 0.006 });
      if (i % 2 === 1) ink(sg, new THREE.TorusGeometry(0.018 - i * 0.0015, 0.004, 4, 10), metal, { y: -0.025, ry: 0, ow: 0 });
      this.segs.push(sg); parent = sg;
    }
    this.tip = new THREE.Object3D(); this.tip.position.z = segLen; parent.add(this.tip);
    ink(parent, G.sphere(0.008, 6, 4), metal, { z: segLen, ow: 0.003 });

    scene.add(g);
    this.pos = new THREE.Vector3();
    this.heading = Math.PI;
    this.pose = { pitch: 0.75, yaw: 0, bend: 0.05, roll: 0, lift: 0 };
    this.cur = { ...this.pose };
    this.walkT = 0; this.walking = 0;
    this.rodBase = [-0.1, 0.82, 0.3]; this.holdY = 0.95;
    if (ch.model) this.loadModel(ch);
    this.anim = 'walk'; this.crankSpeed = 0; this.crankA = 0; this.castT = 0; this.holdTarget = null; this.time = 0;
  }

  setRodColor(c) { this.rodMat.color.setHex(c); }
  playCast() { this.castT = 0.5; }

  update(dt) {
    this.time += dt;
    const fast = this.castT > 0;
    const k = 1 - Math.exp(-dt * (fast ? 22 : 10));
    for (const key in this.pose) this.cur[key] += (this.pose[key] - this.cur[key]) * k;
    const c = this.cur, a = this.anim;
    this.castT = Math.max(0, this.castT - dt);

    // ---- corpo
    if (this.walking > 0.05) this.walkT += dt * 10 * this.walking; else this.walkT *= 0.8;
    const w = Math.min(1, this.walking), sw = Math.sin(this.walkT) * 0.6 * w;
    let lean = 0, twist = 0, crouch = 0;
    if (a === 'charging') { twist = 0.35; lean = -0.1; crouch = 0.18; }
    if (this.castT > 0) { const s = this.castT / 0.5; twist = -0.45 * Math.sin(s * Math.PI); lean = 0.22 * Math.sin(s * Math.PI); crouch = 0.12; }
    if (a === 'fight') { lean = -0.2 + Math.sin(this.time * 7) * 0.02; crouch = 0.25; twist = -c.yaw * 0.3; }
    if (a === 'lure') { lean = -0.04; crouch = 0.06; }
    if (a === 'caught') { lean = -0.05; }
    this.torso.rotation.x += (lean + w * 0.08 - this.torso.rotation.x) * Math.min(1, dt * 10);
    this.torso.rotation.y += (twist + sw * 0.15 - this.torso.rotation.y) * Math.min(1, dt * 10);
    const breathe = Math.sin(this.time * 2.2) * 0.008;
    const bob = Math.abs(Math.sin(this.walkT)) * 0.05 * w;
    this.root.position.y = 0.62 - crouch * 0.12 + bob + breathe;
    this.legs.forEach((L, i) => {
      const sgn = i === 0 ? 1 : -1, ph = sw * sgn;
      L.hip.rotation.x = -ph - crouch * 0.6;
      L.knee.rotation.x = Math.max(0, Math.sin(this.walkT + (i ? Math.PI : 0))) * 0.9 * w + crouch * 1.2;
      L.foot.rotation.x = -crouch * 0.6 - Math.max(0, Math.sin(this.walkT + (i ? Math.PI : 0))) * 0.3 * w;
    });
    this.head.rotation.y = c.yaw * 0.4;
    this.head.rotation.x = a === 'lure' || a === 'fight' ? 0.08 : 0;

    this.group.position.copy(this.pos);
    this.group.rotation.y = this.heading;

    // ---- vara: levanta por cima do ombro ao preparar o arremesso
    const lift = c.lift;
    const rb = this.rodBase;
    this.rodRoot.position.set(rb[0] - lift * 0.08, rb[1] + lift * 0.42 + bob, rb[2] - lift * 0.3);
    this.rodRoot.rotation.set(-c.pitch, c.yaw, c.roll);
    const bb = c.bend / this.segs.length;
    this.segs.forEach((s, i) => { s.rotation.x = bb * (0.4 + i * 0.25); });
    this.crankA += dt * this.crankSpeed * 16;
    this.crank.rotation.x = this.crankA;

    if (this.animated) { this.updateAnimated(dt, w, lean, twist, c, a); return; }
    if (this.rig) { this.updateRig(sw, w, lean, twist, crouch, bob, c, a); return; }
    // ---- braços (IK de dois ossos)
    this.group.updateMatrixWorld(true);
    const R = this.arms[0], Lf = this.arms[1];
    this.rodRoot.localToWorld(_p.set(0, 0, 0.0));
    this.solveArm(R, _p, new THREE.Vector3(-1, -1, -0.4));
    if (this.holdTarget) this.solveArm(Lf, this.holdTarget, new THREE.Vector3(1, -1, -0.3));
    else if (a === 'walk' && w > 0.15) {
      this.torso.localToWorld(_p.set(0.3, 0.02, sw * 0.35));
      this.solveArm(Lf, _p, new THREE.Vector3(1, -0.5, -1));
    } else if (a === 'charging' || this.castT > 0) {
      this.rodRoot.localToWorld(_p.set(0, -0.01, -0.17));
      this.solveArm(Lf, _p, new THREE.Vector3(1, -1, -0.3));
    } else {
      this.knob.getWorldPosition(_p);
      this.solveArm(Lf, _p, new THREE.Vector3(1, -1, -0.3));
    }
  }

  // ------------------------------------------------------------ modelo 3D com esqueleto (Mixamo)
  loadModel(ch) {
    new GLTFLoader().load(ch.model, gl => {
      const m = gl.scene;
      const box = new THREE.Box3().setFromObject(m);
      const S = (ch.height || 1.6) / (box.max.y - box.min.y);
      m.scale.setScalar(S);
      // esconde armas/escudos presos nas mãos (a vara entra no lugar)
      m.traverse(o => { if (/handslot/i.test(o.name)) o.children.forEach(c => { c.visible = false; }); });
      m.traverse(o => {
        if (!o.isSkinnedMesh) return;
        o.castShadow = true; o.frustumCulled = false;
        o.material = toonMap(o.material.map, 0xffffff, { side: THREE.DoubleSide, gradientMap: GRAD_SOFT });
        const ol = new THREE.SkinnedMesh(o.geometry, outlineMat(0.006));
        ol.bind(o.skeleton, o.bindMatrix); ol.frustumCulled = false; ol.raycast = () => {};
        o.parent.add(ol);
      });
      const find = n => m.getObjectByName('mixamorig' + n) || m.getObjectByName('mixamorig:' + n) || m.getObjectByName(n);
      if (gl.animations.length && find('upperarmr')) { this.setupAnimated(m, gl, S, ch, find); return; }
      const rig = {
        scale: S, hips: find('Hips'), spine: find('Spine'), spine1: find('Spine1'), spine2: find('Spine2'), neck: find('Neck'), head: find('Head'),
        armR: { up: find('RightArm'), fore: find('RightForeArm'), hand: find('RightHand') },
        armL: { up: find('LeftArm'), fore: find('LeftForeArm'), hand: find('LeftHand') },
        legs: [
          { up: find('LeftUpLeg'), leg: find('LeftLeg'), foot: find('LeftFoot') },
          { up: find('RightUpLeg'), leg: find('RightLeg'), foot: find('RightFoot') },
        ],
        fingers: [],
      };
      if (!rig.hips || !rig.armR.up || !rig.legs[0].up) { console.warn('Esqueleto não reconhecido em', ch.model); return; }
      for (const side of ['Left', 'Right']) for (const f of ['Index', 'Middle', 'Ring', 'Pinky']) for (const k of [1, 2, 3]) {
        const b = find(side + 'Hand' + f + k); if (b) rig.fingers.push(b);
      }
      rig.hipsRest = rig.hips.position.clone();
      rig.rest = [];
      m.traverse(o => { if (o.isBone) rig.rest.push([o, o.quaternion.clone()]); });
      this.root.visible = false;
      this.group.add(m);
      this.glb = m; this.rig = rig;
      this.rodBase = ch.rodBase || this.rodBase;
      this.holdY = ch.holdY || this.holdY;
    }, undefined, err => console.warn('Falha ao carregar', ch.model, err));
  }

  // personagem com animações prontas (KayKit): mixer + IK dos braços por cima
  setupAnimated(m, gl, S, ch, find) {
    const mixer = new THREE.AnimationMixer(m);
    const clips = {};
    for (const c of gl.animations) clips[c.name] = c;
    const rig = {
      scale: S, mixer, clips, actions: {}, cur: null, hips: find('hips'), spine: find('spine'), chest: find('chest'), head: find('head'),
      armR: { up: find('upperarmr'), fore: find('lowerarmr'), hand: find('wristr') },
      armL: { up: find('upperarml'), fore: find('lowerarml'), hand: find('wristl') },
    };
    // altura do ombro para posicionar a vara
    m.updateMatrixWorld(true);
    const sh = rig.armR.up.getWorldPosition(new THREE.Vector3());
    this.rodBase = [-0.12, sh.y - 0.3, 0.3];
    this.holdY = sh.y - 0.15;
    this.root.visible = false;
    this.group.add(m);
    this.glb = m; this.rig = rig; this.animated = true;
    this.playClip('Idle', 0);
  }

  playClip(name, fade = 0.2, { once = false, speed = 1 } = {}) {
    const R = this.rig; if (!R.clips[name]) return;
    let act = R.actions[name];
    if (!act) { act = R.actions[name] = R.mixer.clipAction(R.clips[name]); }
    act.timeScale = speed;
    if (R.cur === act && !once) return;
    act.reset();
    act.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    act.clampWhenFinished = once;
    act.play();
    if (R.cur && R.cur !== act) R.cur.crossFadeTo(act, fade, false);
    R.cur = act; R.curName = name;
  }

  updateAnimated(dt, w, lean, twist, c, a) {
    const R = this.rig;
    // escolhe a animação do corpo
    let clip = 'Idle', speed = 1;
    if (a === 'walk' || a === 'caught') {
      if (this.walking > 1.15) { clip = 'Running_A'; speed = 0.8 + (this.walking - 1) * 0.5; }
      else if (this.walking > 0.08) { clip = 'Walking_A'; speed = 0.6 + this.walking * 0.7; }
    }
    if (a === 'fight') clip = '2H_Melee_Idle';
    if (a === 'charging') clip = '2H_Melee_Idle';
    if (this.castT > 0) clip = 'Throw';
    if (a === 'caught' && this.walking <= 0.08 && this.time - (this.caughtAt || 0) < 1.6) clip = 'Cheer';
    if (a === 'caught' && this._lastAnim !== 'caught') this.caughtAt = this.time;
    this._lastAnim = a;
    if (clip !== R.curName) this.playClip(clip, clip === 'Throw' ? 0.08 : 0.22, { once: clip === 'Throw' || clip === 'Cheer', speed: clip === 'Throw' ? 1.6 : speed });
    else if (R.cur) R.cur.timeScale = speed;
    R.mixer.update(dt);
    // ajustes por cima da animação
    const gq = this.group.quaternion;
    const X = _ax.set(1, 0, 0).applyQuaternion(gq), Y = _ay.set(0, 1, 0);
    if (R.spine) { this.rotW(R.spine, X, lean * 0.5); this.rotW(R.spine, Y, twist * 0.5); }
    if (R.chest) this.rotW(R.chest, Y, twist * 0.3);
    if (R.head) this.rotW(R.head, Y, c.yaw * 0.3);
    // braços: direita sempre na vara; esquerda livre ao andar/comemorar
    this.rodRoot.localToWorld(_p.set(0, 0, 0));
    this.solveRigArm(R.armR, _p, _pole.set(-1, -1, -0.5));
    const cheering = R.curName === 'Cheer';
    if (this.holdTarget && !cheering) this.solveRigArm(R.armL, this.holdTarget, _pole.set(1, -1, -0.3));
    else if ((a === 'walk' && w > 0.08) || cheering) { /* braço esquerdo da animação */ }
    else if (a === 'charging' || this.castT > 0) {
      this.rodRoot.localToWorld(_p.set(0, -0.01, -0.17));
      this.solveRigArm(R.armL, _p, _pole.set(1, -1, -0.3));
    } else {
      this.knob.getWorldPosition(_p);
      this.solveRigArm(R.armL, _p, _pole.set(1, -1, -0.3));
    }
  }

  rotW(bone, axis, ang) { _qa.setFromAxisAngle(axis, ang); this.rotWQ(bone, _qa); }
  rotWQ(bone, r) {
    bone.parent.getWorldQuaternion(_qp);
    _qb.copy(_qp).multiply(bone.quaternion).premultiply(r);
    bone.quaternion.copy(_qp.invert().multiply(_qb));
  }

  updateRig(sw, w, lean, twist, crouch, bob, c, a) {
    const R = this.rig;
    for (const [b, q] of R.rest) b.quaternion.copy(q);
    R.hips.position.copy(R.hipsRest);
    R.hips.position.y += (bob - crouch * 0.1) / R.scale;
    const gq = this.group.quaternion;
    const X = _ax.set(1, 0, 0).applyQuaternion(gq), Y = _ay.set(0, 1, 0);
    // tronco e cabeça
    this.rotW(R.spine, X, lean * 0.6 + w * 0.06);
    this.rotW(R.spine1, X, lean * 0.4);
    this.rotW(R.spine, Y, twist * 0.6 + sw * 0.12);
    this.rotW(R.spine2, Y, twist * 0.4);
    this.rotW(R.neck, Y, c.yaw * 0.35);
    if (a === 'lure' || a === 'fight') this.rotW(R.head, X, 0.15);
    // pernas
    R.legs.forEach((L, i) => {
      const sgn = i === 0 ? 1 : -1, ph = sw * sgn;
      const kb = Math.max(0, Math.sin(this.walkT + (i ? Math.PI : 0)));
      this.rotW(L.up, X, -ph - crouch * 0.6);
      this.rotW(L.leg, X, kb * 0.9 * w + crouch * 1.2);
      this.rotW(L.foot, X, -crouch * 0.6 - kb * 0.3 * w);
    });
    // dedos fechados segurando a vara
    for (const f of R.fingers) f.quaternion.multiply(_qa.setFromAxisAngle(_az.set(1, 0, 0), 0.9));
    // braços: mão direita no cabo, esquerda na manivela / peixe / balançando
    this.rodRoot.localToWorld(_p.set(0, 0, 0));
    this.solveRigArm(R.armR, _p, _pole.set(-1, -1, -0.5));
    if (this.holdTarget) this.solveRigArm(R.armL, this.holdTarget, _pole.set(1, -1, -0.3));
    else if (a === 'walk' && w > 0.15) {
      R.armL.up.getWorldPosition(_p);
      _p.add(_t.set(0.12, -0.5, sw * 0.35).applyQuaternion(gq));
      this.solveRigArm(R.armL, _p, _pole.set(1, -0.3, -1));
    } else if (a === 'charging' || this.castT > 0) {
      this.rodRoot.localToWorld(_p.set(0, -0.01, -0.17));
      this.solveRigArm(R.armL, _p, _pole.set(1, -1, -0.3));
    } else {
      this.knob.getWorldPosition(_p);
      this.solveRigArm(R.armL, _p, _pole.set(1, -1, -0.3));
    }
  }

  solveRigArm(arm, T, poleLocal) {
    const S = arm.up.getWorldPosition(new THREE.Vector3());
    const E0 = arm.fore.getWorldPosition(new THREE.Vector3());
    const H0 = arm.hand.getWorldPosition(new THREE.Vector3());
    const A = S.distanceTo(E0), B = E0.distanceTo(H0) + 0.05;
    const d = T.clone().sub(S);
    const dist = Math.min(d.length(), A + B - 1e-3);
    const dn = d.normalize();
    const cosA = Math.max(-1, Math.min(1, (A * A + dist * dist - B * B) / (2 * A * dist)));
    const ang = Math.acos(cosA);
    const pl = poleLocal.clone().applyQuaternion(this.group.quaternion).normalize();
    pl.addScaledVector(dn, -pl.dot(dn)).normalize();
    const u1 = dn.clone().multiplyScalar(Math.cos(ang)).addScaledVector(pl, Math.sin(ang));
    this.rotWQ(arm.up, _qa.setFromUnitVectors(E0.clone().sub(S).normalize(), u1));
    const E = arm.fore.getWorldPosition(new THREE.Vector3()), H = arm.hand.getWorldPosition(new THREE.Vector3());
    const goal = S.clone().addScaledVector(dn, dist);
    this.rotWQ(arm.fore, _qa.setFromUnitVectors(H.sub(E).normalize(), goal.sub(E).normalize()));
  }

  solveArm(arm, targetWorld, pole) {
    const T = this.torso.worldToLocal(_v.copy(targetWorld));
    const S = arm.sh.position;
    const d = _w.subVectors(T, S);
    let dist = d.length();
    const A = arm.a, B = arm.b + 0.07;
    dist = Math.min(dist, A + B - 1e-3);
    const dn = d.normalize();
    const cosA = Math.max(-1, Math.min(1, (A * A + dist * dist - B * B) / (2 * A * dist)));
    const ang = Math.acos(cosA);
    const pl = pole.clone().normalize();
    pl.addScaledVector(dn, -pl.dot(dn)).normalize();
    const u1 = dn.clone().multiplyScalar(Math.cos(ang)).addScaledVector(pl, Math.sin(ang));
    arm.sh.quaternion.setFromUnitVectors(DOWN, u1);
    const E = S.clone().addScaledVector(u1, A);
    const u2 = dn.clone().multiplyScalar(dist).add(S).sub(E).normalize();
    _q.copy(arm.sh.quaternion).invert();
    u2.applyQuaternion(_q);
    arm.el.quaternion.setFromUnitVectors(DOWN, u2);
  }

  tipWorld(v) { return this.tip.getWorldPosition(v); }

  dispose() { this.scene.remove(this.group); }
}

export { INK };
