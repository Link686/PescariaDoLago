import * as THREE from 'three';
import { toonMap, toon, outlineMat } from './toon.js';
import { waterDepth, pondN, pointAt, LILY_SPOTS, ROCK_SPOTS, DEEP_SPOT, rng } from './world.js';

const texCache = new Map();
const geoCache = new Map();
const WATER_TINT = new THREE.Color(0x2c6a68);
const eyeMat = toon(0x0a0a0a);

// Peixes aparecem maiores do que o tamanho real para serem bem visíveis na água
export const VIS_SCALE = 1.6;

export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
export function lerpAngle(a, b, t) { return a + wrapAngle(b - a) * Math.min(1, t); }
const hexRgb = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
const randInt = ([a, b]) => a + Math.floor(Math.random() * (b - a + 1));

function fishTexture(sp) {
  if (texCache.has(sp.id)) return texCache.get(sp.id);
  const W = 256, H = 128;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(W, H); const d = img.data;
  const back = hexRgb(sp.colors.back), belly = hexRgb(sp.colors.belly), mark = hexRgb(sp.colors.mark);
  const r = rng(sp.id.length * 977 + sp.id.charCodeAt(0) * 31);
  const spots = [];
  if (sp.pattern === 'spots') for (let i = 0; i < 70; i++) spots.push([r(), 0.12 + r() * 0.8, 0.012 + r() * 0.025]);
  for (let y = 0; y < H; y++) {
    const v = y / H; // 0 = cabeça, 1 = cauda
    for (let x = 0; x < W; x++) {
      const u = x / W;
      const dors = -Math.sin(2 * Math.PI * u); // 1 = dorso, -1 = barriga
      let c = mixc(belly, back, smooth(-0.45, 0.55, dors));
      const n = Math.sin(x * 1.7 + y * 0.9) * Math.sin(x * 0.6 - y * 2.1) * 0.06;
      if (sp.pattern === 'bars' && v > 0.18 && v < 0.86 && dors > -0.5) {
        const nb = sp.id === 'tucunare' ? 3 : 7;
        const ph = ((v - 0.18) / 0.68) * nb, fr = ph - Math.floor(ph);
        if (fr < 0.3) c = mixc(c, mark, sp.id === 'tucunare' ? 0.8 : 0.4);
      }
      if (sp.pattern === 'stripe') {
        const dd = Math.abs(dors - 0.05);
        if (dd < 0.07 && v > 0.15 && v < 0.92) c = mixc(c, mark, 0.55 * (1 - dd / 0.07));
        if (sp.id === 'dourado' && Math.sin(dors * 40) > 0.85 && dors > -0.3) c = mixc(c, mark, 0.35);
      }
      if (sp.pattern === 'spots') {
        for (const s of spots) {
          let du = Math.abs(u - s[0]); du = Math.min(du, 1 - du);
          const dv = v - s[1];
          if (du * du * 0.25 + dv * dv < s[2] * s[2] && dors > -0.55) { c = mixc(c, mark, 0.85); break; }
        }
      }
      if (sp.pattern === 'scales') {
        const sc = Math.sin(u * W * 0.5 + (Math.floor(v * H / 4) % 2) * 1.5) * Math.sin(v * H * 0.8);
        if (sc > 0.55) c = mixc(c, [0, 0, 0], 0.12);
        const red = smooth(0.55, 0.95, v) * smooth(-0.9, 0.2, -Math.abs(dors) + 0.3);
        c = mixc(c, mark, red * 0.75);
      }
      if (sp.pattern === 'plain') c = mixc(c, mark, Math.max(0, Math.sin(x * 0.21) * Math.sin(y * 0.33)) * 0.15);
      if (sp.ocellus) {
        for (const uc of [0, 0.5, 1]) {
          const du = (u - uc) * 2.2, dv = (v - 0.9);
          const rr = Math.hypot(du, dv);
          if (rr < 0.045) c = rr < 0.025 ? [230, 140, 40] : [20, 20, 20];
        }
      }
      if (Math.abs(v - 0.24) < 0.008 && dors > -0.7) c = mixc(c, [0, 0, 0], 0.25);
      const i4 = (y * W + x) * 4;
      d[i4] = Math.max(0, Math.min(255, c[0] * (1 + n)));
      d[i4 + 1] = Math.max(0, Math.min(255, c[1] * (1 + n)));
      d[i4 + 2] = Math.max(0, Math.min(255, c[2] * (1 + n)));
      d[i4 + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  texCache.set(sp.id, tex);
  return tex;
}

function finShape(pts) {
  const s = new THREE.Shape();
  s.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
  s.closePath();
  const g = new THREE.ShapeGeometry(s);
  g.rotateY(Math.PI / 2); // plano YZ, +x vira -z (para trás)
  return g;
}

function fishGeometries(sp) {
  if (geoCache.has(sp.id)) return geoCache.get(sp.id);
  const { w, h } = sp.shape;
  const body = new THREE.SphereGeometry(0.5, 28, 18);
  body.rotateX(Math.PI / 2); // polos no eixo z, cabeça em +z
  const p = body.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    let s = z < 0 ? 1 - 0.5 * Math.pow(-z * 2, 1.6) : 1 - 0.15 * Math.pow(z * 2, 2);
    const flat = sp.whiskers && y < 0 ? 0.7 : 1;
    p.setXYZ(i, x * w * s, y * h * s * flat, z); // largura total = w, altura total = h
  }
  body.computeVertexNormals();
  const fork = sp.whiskers ? 0.04 : 0.09;
  const g = {
    body,
    tail: finShape([[0, 0.02], [0.2, h * 0.6], [0.2 - fork, 0], [0.2, -h * 0.6], [0, -0.02]]),
    dorsal: finShape(sp.id === 'pirarucu' ? [[0, 0], [0.04, h * 0.25], [0.18, h * 0.22], [0.2, 0]] : [[0, 0], [0.05, h * 0.5], [0.28, h * 0.22], [0.32, 0]]),
    anal: finShape([[0, 0], [0.06, -h * 0.28], [0.16, -h * 0.12], [0.18, 0]]),
    pect: (() => { const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(-0.12, 0.03); s.lineTo(-0.1, -0.04); s.closePath(); return new THREE.ShapeGeometry(s); })(),
    eye: new THREE.SphereGeometry(0.028, 10, 8),
    whisker: (() => { const c = new THREE.CylinderGeometry(0.003, 0.006, 0.3, 4); c.translate(0, 0.15, 0); return c; })(),
  };
  geoCache.set(sp.id, g);
  return g;
}

export function makeFishMesh(sp) {
  const g = fishGeometries(sp);
  const { w, h } = sp.shape;
  const bodyMat = toonMap(fishTexture(sp));
  const finMat = toon(sp.colors.fin, { unique: true, params: { side: THREE.DoubleSide, transparent: true, opacity: 0.92 } });
  const group = new THREE.Group(); group.rotation.order = 'YXZ';
  const inner = new THREE.Group(); group.add(inner);
  const body = new THREE.Mesh(g.body, bodyMat); inner.add(body);
  body.add(new THREE.Mesh(g.body, outlineMat(0.028)));
  const tail = new THREE.Group(); tail.position.z = -0.44; inner.add(tail);
  tail.add(new THREE.Mesh(g.tail, finMat));
  const dorsal = new THREE.Mesh(g.dorsal, finMat); dorsal.position.set(0, h * 0.42, 0.16); inner.add(dorsal);
  const anal = new THREE.Mesh(g.anal, finMat); anal.position.set(0, -h * 0.38, -0.12); inner.add(anal);
  for (const sgn of [-1, 1]) {
    const pf = new THREE.Mesh(g.pect, finMat);
    pf.position.set(sgn * w * 0.5, -h * 0.15, 0.2); pf.rotation.set(0, sgn > 0 ? -Math.PI / 2 - 0.5 : Math.PI / 2 + 0.5, 0.4 * sgn);
    inner.add(pf);
    const e = new THREE.Mesh(g.eye, eyeMat); e.position.set(sgn * w * 0.36, h * 0.1, 0.34); e.scale.setScalar(1.35); inner.add(e);
    if (sp.whiskers) for (const k of [0, 1]) {
      const wk = new THREE.Mesh(g.whisker, finMat);
      wk.position.set(sgn * w * 0.25, -h * 0.05 - k * 0.04, 0.47);
      wk.rotation.set(Math.PI / 2 - 0.3 + k * 0.5, 0, -sgn * (0.6 + k * 0.3));
      inner.add(wk);
    }
  }
  return { group, inner, tail, mats: [bodyMat, finMat], bases: [new THREE.Color(1, 1, 1), finMat.color.clone()] };
}

// ---------------------------------------------------------------
export class Fish {
  constructor(sp, scene) {
    this.sp = sp; this.scene = scene;
    const t = Math.random() < 0.06 ? 0.8 + Math.random() * 0.2 : Math.pow(Math.random(), 2.2);
    this.sizeF = t;
    this.lenCm = Math.round((sp.min + (sp.max - sp.min) * t) * 10) / 10;
    this.lenM = this.lenCm / 100;
    this.vis = Math.max(0.11, this.lenM);
    this.weightKg = sp.a * Math.pow(this.lenCm, 3) / 1000;
    const m = makeFishMesh(sp);
    this.group = m.group; this.inner = m.inner; this.tail = m.tail; this.mats = m.mats; this.bases = m.bases;
    this.group.scale.setScalar(this.vis * VIS_SCALE);
    scene.add(this.group);
    this.pos = new THREE.Vector3();
    this.heading = Math.random() * Math.PI * 2; this.speed = 0; this.pitch = 0;
    this.target = new THREE.Vector2(); this.timer = 0; this.cruise = 0.3;
    this.home = this.chooseHome();
    this.prefDepth = sp.bottom ? 99 : sp.depth[0] + Math.random() * (sp.depth[1] - sp.depth[0]);
    this.pickTarget();
    this.pos.set(this.target.x, 0, this.target.y);
    this.pos.y = -Math.max(0.2, Math.min(this.prefDepth, waterDepth(this.pos.x, this.pos.z) - 0.25));
    this.pickTarget();
    this.state = 'wander'; this.interest = 0; this.spook = 0; this.lure = null;
    this.fleeFrom = new THREE.Vector3(); this.nibblesLeft = 0; this.wag = Math.random() * 10; this.tintK = -1;
  }

  chooseHome() {
    const z = this.sp.zone, pick = a => a[Math.floor(Math.random() * a.length)];
    if (z === 'lilies') return { ...pick(LILY_SPOTS), r: 5 };
    if (z === 'rocks') return { ...pick(ROCK_SPOTS), r: 5 };
    if (z === 'deep') return { x: DEEP_SPOT.x, z: DEEP_SPOT.z, r: this.sp.legendary ? 6 : 10 };
    return null;
  }

  pickTarget() {
    const minD = this.sp.bottom ? 1.8 : 0.5;
    for (let i = 0; i < 25; i++) {
      let x, z;
      if (this.home) {
        const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * this.home.r;
        x = this.home.x + Math.cos(a) * r; z = this.home.z + Math.sin(a) * r;
      } else {
        const p = pointAt(Math.random() * Math.PI * 2, 0.55 + Math.random() * 0.35); x = p.x; z = p.z;
      }
      if (waterDepth(x, z) >= minD && pondN(x, z) < 0.93) { this.target.set(x, z); break; }
    }
    this.timer = 5 + Math.random() * 9;
    this.cruise = this.sp.speed * (0.15 + Math.random() * 0.15);
  }

  sight(lure) { return (5 + 4 * (1 - this.sp.wariness) + this.lenM * 2) * (lure.def.sight || 1); }

  steer(tx, tz, speed, turn, dt) {
    const want = Math.atan2(tx - this.pos.x, tz - this.pos.z);
    const diff = wrapAngle(want - this.heading), mt = turn * dt;
    this.heading = wrapAngle(this.heading + Math.max(-mt, Math.min(mt, diff)));
    this.speed += (speed - this.speed) * Math.min(1, dt * 2);
    const nx = this.pos.x + Math.sin(this.heading) * this.speed * dt;
    const nz = this.pos.z + Math.cos(this.heading) * this.speed * dt;
    if (waterDepth(nx, nz) > 0.4 && pondN(nx, nz) < 0.96) { this.pos.x = nx; this.pos.z = nz; }
    else { this.heading = wrapAngle(this.heading + 2.5 * dt + 0.3); if (this.state === 'wander') this.pickTarget(); }
  }

  followDepth(dt, d, rate) {
    const wd = waterDepth(this.pos.x, this.pos.z);
    const td = Math.max(0.15, Math.min(d, wd - 0.18));
    this.pos.y += (-td - this.pos.y) * Math.min(1, dt * rate);
  }

  giveUp(spook, from) {
    const l = this.lure;
    this.state = 'flee'; this.orbA = undefined;
    this.timer = 1.2 + Math.random();
    this.spook = Math.max(this.spook, spook);
    this.interest = 0;
    this.fleeFrom.copy(from || (l ? l.pos : this.pos));
    if (l && l.claimedBy === this) l.claimedBy = null;
    if (l && l.chasers) l.chasers.delete(this);
    this.lure = null;
  }

  // ---------- reação a eventos de isca
  onSplash(lure) {
    if (this.state !== 'wander') return;
    const d = Math.hypot(lure.pos.x - this.pos.x, lure.pos.z - this.pos.z);
    const pref = this.sp.pref[lure.type];
    if (this.sp.aggressive && d < 7 && pref > 0.3) this.interest = Math.min(1.1, this.interest + 0.5 * pref * lure.def.attract);
    else if (d < 3.5 && -this.pos.y < 3) this.giveUp(5 + Math.random() * 4, lure.pos);
  }

  onTwitch(lure, now) {
    if (this.state !== 'wander' || this.spook > 0) return;
    const pref = this.sp.pref[lure.type];
    if (pref < 0.05) return;
    const d = Math.hypot(lure.pos.x - this.pos.x, lure.pos.z - this.pos.z);
    if (d < this.sight(lure) * (0.8 + 0.4 * this.sp.motion.twitch) && Math.abs(this.pos.y - lure.pos.y) < 2.5) {
      const recent = lure.twitches.filter(t => now - t < 2.5).length;
      if (recent > 3 && Math.random() < this.sp.wariness) { this.giveUp(8, lure.pos); return; }
      this.interest += 0.3 * pref * lure.def.attract * this.sp.motion.twitch * (1 - this.sp.wariness * 0.5);
    }
  }

  considerLures(dt, lures, ctx) {
    const sp = this.sp;
    if (this.spook > 0) { this.interest = Math.max(0, this.interest - dt * 0.12); return null; }
    let best = null, bestD = 1e9;
    for (const l of lures) {
      if (!l.inWater) continue;
      if (l.claimedBy && l.claimedBy.state === 'bite') continue;
      if (sp.pref[l.type] < 0.05) continue;
      const d = Math.hypot(l.pos.x - this.pos.x, l.pos.z - this.pos.z);
      if (d < this.sight(l) && Math.abs(this.pos.y - l.pos.y) < 2 && d < bestD) { best = l; bestD = d; }
    }
    if (!best) { this.interest = Math.max(0, this.interest - dt * 0.08); return null; }
    const l = best;
    // Cada espécie gosta de um tipo de movimento (parada, lenta, rápida); rápida demais assusta os desconfiados
    const mo = sp.motion;
    let m;
    const onBottom = l.type === 'sink' && -l.pos.y > waterDepth(l.pos.x, l.pos.z) - 0.5;
    if (l.speed > 4.0) m = sp.wariness > 0.6 ? -0.9 : mo.fast;
    else if (l.speed > 1.4) m = mo.fast;
    else if (l.speed > 0.25) m = mo.slow;
    else if (l.still < 4 || (onBottom && sp.bottom)) m = mo.still * (onBottom || !sp.bottom ? 1 : 0.3);
    else if (mo.still >= 0.5) m = mo.still * 0.7; // estas espécies gostam de isca parada
    else m = -0.35;
    // competição: outro peixe já perseguindo deixa este mais animado
    if (l.chasers && l.chasers.size > 0 && m > 0) m *= 1 + 0.25 * Math.min(2, l.chasers.size) * (sp.aggressive ? 1.5 : 1);
    if (m === 0) m = -0.15;
    const close = 1 - 0.6 * bestD / this.sight(l);
    this.interest += dt * 0.24 * sp.pref[l.type] * l.def.attract * m * close * (1 - sp.wariness * 0.5);
    this.interest = Math.max(0, Math.min(1.2, this.interest));
    if (this.interest >= 1) {
      this.lure = l; this.state = 'approach'; this.timer = 0;
      (l.chasers || (l.chasers = new Set())).add(this);
      // 3. cada peixe vem num ritmo: cauteloso (para e anda), constante ou arrancada final
      // ou ataca de uma vez (mesmo com a isca em movimento), ou fica rondando, ou vem no seu ritmo
      const r = Math.random();
      const pStrike = sp.aggressive ? 0.38 : 0.12 + (1 - sp.wariness) * 0.12;
      const pCircle = 0.25 + sp.wariness * 0.35;
      if (r < pStrike) this.style = 'strike';
      else if (r < pStrike + pCircle) this.style = 'circle';
      else {
        const r2 = Math.random();
        this.style = r2 < (sp.aggressive ? 0.5 : 0.15) ? 'dash' : r2 < (sp.aggressive ? 0.5 : 0.15) + sp.wariness * 0.6 ? 'cautious' : 'steady';
      }
      this.styleK = 0.8 + Math.random() * 0.4;
      this.orbA = undefined; this.circleT = 2.5 + Math.random() * 4; this.orbDir = Math.random() < 0.5 ? 1 : -1;
      this.orbR = 1.3 + this.vis * 1.2 + Math.random() * 1.2;
      this.lastTw = l.twitches.length ? l.twitches[l.twitches.length - 1] : -1;
      ctx.onApproach(this, l);
    }
    return best;
  }

  update(dt, lures, ctx) {
    if (this.state === 'hooked' || this.state === 'caught') return;
    const sp = this.sp;
    this.spook = Math.max(0, this.spook - dt);
    this.timer -= dt;
    const l = this.lure;
    switch (this.state) {
      case 'wander': {
        const seen = this.considerLures(dt, lures, ctx);
        if (this.state !== 'wander') break;
        let tx = this.target.x, tz = this.target.y, spd = this.cruise, depth = this.prefDepth;
        if (seen && this.interest > 0.45) { tx = seen.pos.x; tz = seen.pos.z; spd = sp.speed * 0.25; depth = -seen.pos.y; }
        this.steer(tx, tz, spd, 1.0, dt);
        if (this.timer <= 0 || Math.hypot(this.target.x - this.pos.x, this.target.y - this.pos.z) < 1.2) this.pickTarget();
        this.followDepth(dt, depth, 0.6);
        break;
      }
      case 'flee': {
        const ax = this.pos.x - this.fleeFrom.x, az = this.pos.z - this.fleeFrom.z;
        this.steer(this.pos.x + ax * 3, this.pos.z + az * 3, sp.speed * 1.1, 4, dt);
        this.followDepth(dt, Math.max(this.prefDepth, 2), 1);
        if (this.timer <= 0) { this.state = 'wander'; this.pickTarget(); }
        break;
      }
      case 'approach': {
        if (!l || !l.inWater) { this.giveUp(2); break; }
        const d = Math.hypot(l.pos.x - this.pos.x, l.pos.z - this.pos.z);
        const busy = l.claimedBy && l.claimedBy !== this;
        let spd;
        if (this.style === 'dash') spd = d > 4 ? sp.speed * 0.35 : sp.speed * 1.15;
        else if (this.style === 'cautious') spd = sp.speed * (Math.sin(this.timer * -2.2 + this.wag * 0.1) > 0 ? 0.32 : 0.04);
        else spd = sp.speed * (d > 3 ? 0.5 : 0.28);
        spd *= this.styleK;
        if (l.chasers && l.chasers.size > 1) spd *= 1.25; // corrida pela isca
        let tx = l.pos.x, tz = l.pos.z, turn = this.style === 'dash' && d < 4 ? 3.5 : 2.2;
        if (this.style === 'strike' && !busy) {
          // ataque: dispara direto na isca, prevendo para onde ela vai
          const lead = Math.min(0.6, d / (sp.speed * 2));
          tx = l.pos.x + (l.vx || 0) * lead; tz = l.pos.z + (l.vz || 0) * lead;
          spd = sp.speed * (d > 6 ? 1.2 : 1.75) * this.styleK; turn = 6;
        } else if (this.style === 'circle' && !busy) {
          // ronda a isca, acompanhando quando ela se mexe
          this.orbA = this.orbA === undefined ? Math.atan2(this.pos.x - l.pos.x, this.pos.z - l.pos.z) : this.orbA;
          if (d < this.orbR + 2) this.orbA += this.orbDir * dt * (sp.speed * 0.4) / this.orbR;
          const rr = this.orbR * (0.85 + 0.15 * Math.sin(this.timer * 0.7 + this.wag));
          tx = l.pos.x + Math.sin(this.orbA) * rr; tz = l.pos.z + Math.cos(this.orbA) * rr;
          spd = sp.speed * (d > this.orbR + 1.5 ? 0.6 : 0.4); turn = 3;
          this.circleT -= dt;
          // um puxão na isca enquanto ronda pode provocar o ataque
          const tw = l.twitches.length ? l.twitches[l.twitches.length - 1] : -1;
          let provoked = false;
          if (tw !== this.lastTw) { this.lastTw = tw; provoked = Math.random() < 0.35 + sp.motion.twitch * 0.2; }
          if (provoked || this.circleT <= 0) {
            const roll = Math.random();
            if (provoked || roll < 0.3 + (sp.aggressive ? 0.25 : 0)) { this.style = 'strike'; this.styleK = 1; }
            else if (roll < 0.62) { this.giveUp(4 + Math.random() * 3); break; } // perdeu o interesse
            else { this.circleT = 2 + Math.random() * 3; if (Math.random() < 0.4) this.orbDir *= -1; }
          }
        }
        if (busy) {
          // outro peixe está na isca: fica rondando por perto esperando a vez
          const a0 = Math.atan2(this.pos.x - l.pos.x, this.pos.z - l.pos.z) + 0.8;
          const rr = 1.0 + this.vis * 1.5;
          tx = l.pos.x + Math.sin(a0) * rr; tz = l.pos.z + Math.cos(a0) * rr; spd = sp.speed * 0.3;
        }
        this.steer(tx, tz, spd, turn, dt);
        this.wakeT = (this.wakeT || 0) - dt;
        if (this.wakeT <= 0 && this.pos.y > -1.2) { this.wakeT = spd > sp.speed * 1.2 ? 0.1 : spd > sp.speed * 0.7 ? 0.2 : 0.45; ctx.onWake && ctx.onWake(this); }
        this.followDepth(dt, -l.pos.y, 1.5);
        if (this.style !== 'strike' && l.speed > 3.0 && sp.motion.fast < 1 && Math.random() < dt * sp.wariness * 2.5) { ctx.onWary(this, l); this.giveUp(5); break; }
        if (this.timer < (this.style === 'circle' ? -40 : -15)) { this.giveUp(4); break; }
        const strike = this.style === 'strike';
        if (!busy && this.style !== 'circle' && d < (strike ? 0.4 : 0.2) + this.vis * (strike ? 0.7 : 0.55) && Math.abs(this.pos.y - l.pos.y) < (strike ? 0.9 : 0.5) + this.vis * 0.3) {
          l.claimedBy = this;
          // quem chega numa arrancada morde quase direto
          this.state = 'nibble'; this.nibblesLeft = this.style === 'dash' || strike ? 0 : randInt(sp.nibbles); this.timer = strike ? 0.02 : this.style === 'dash' ? 0.15 : 0.5 + Math.random() * 0.9;
        }
        break;
      }
      case 'nibble':
      case 'bite': {
        if (!l || !l.inWater || l.claimedBy !== this) { this.giveUp(2); break; }
        const dx = l.pos.x - this.pos.x, dz = l.pos.z - this.pos.z, d = Math.hypot(dx, dz);
        this.heading = lerpAngle(this.heading, Math.atan2(dx, dz), dt * 5);
        const reach = this.vis * 0.5 + 0.05;
        if (this.state === 'nibble' && d > reach + 0.9) {
          this.state = 'approach'; this.timer = 0; l.claimedBy = null;
          if (Math.random() < sp.wariness * 0.5) this.giveUp(6);
          break;
        }
        const tx = l.pos.x - Math.sin(this.heading) * reach, tz = l.pos.z - Math.cos(this.heading) * reach;
        const k = Math.min(1, dt * 4);
        this.pos.x += (tx - this.pos.x) * k; this.pos.z += (tz - this.pos.z) * k;
        this.pos.y += ((l.pos.y - 0.03) - this.pos.y) * k;
        this.speed *= 0.9;
        if (this.state === 'nibble') {
          if (this.timer <= 0) {
            if (this.nibblesLeft > 0) {
              this.nibblesLeft--; this.timer = 0.55 + Math.random() * 1.0;
              ctx.onNibble(this, l);
            } else {
              this.state = 'bite';
              this.timer = sp.window * (1 - 0.2 * this.sizeF) * l.def.window;
              ctx.onBite(this, l);
            }
          }
        } else if (this.timer <= 0) { ctx.onMiss(this, l); this.giveUp(8); }
        break;
      }
    }
    this.render(dt);
  }

  render(dt) {
    this.wag += dt * Math.min(28, 3 + this.speed * 4 / Math.max(0.25, this.vis));
    this.tail.rotation.y = Math.sin(this.wag) * 0.4;
    this.inner.rotation.y = Math.sin(this.wag - 1) * 0.06;
    this.group.position.copy(this.pos);
    this.group.rotation.set(this.pitch, this.heading, 0);
    const k = Math.min(0.55, Math.max(0, -this.pos.y / 7));
    if (Math.abs(k - this.tintK) > 0.01) {
      this.tintK = k;
      this.mats.forEach((m, i) => m.color.copy(this.bases[i]).lerp(WATER_TINT, k));
    }
  }

  mouth(out) {
    const r = this.vis * 0.5 * VIS_SCALE, c = Math.cos(this.pitch);
    return out.set(this.pos.x + Math.sin(this.heading) * r * c, this.pos.y - Math.sin(this.pitch) * r, this.pos.z + Math.cos(this.heading) * r * c);
  }

  dispose() {
    this.scene.remove(this.group);
    this.mats.forEach(m => m.dispose());
  }
}
