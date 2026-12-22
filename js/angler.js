import * as THREE from 'three';
import { waterDepth, groundHeight, isWalkable, onDock, terrainHeight, pointAt, SHOP } from './world.js';
import { lerpAngle, wrapAngle } from './fish.js';
import { Fight } from './fight.js';
import { PlayerModel, CHARACTERS } from './player.js';
import { toon, ink, G } from './toon.js';
import { RODS, LURES, RENT_SECONDS, rodById, lureById } from './shop.js';
import { fishValue } from './species.js';
import { fmtCm, fmtWeight } from './records.js';
import { key, helpLine } from './glyphs.js';

export const PLAYER_COLORS = [
  { css: '#ff9f43' },
  { css: '#42a5f5' },
  { css: '#ffca28' },
  { css: '#66bb6a' },
];
const SPAWNS = (() => {
  const l = pointAt(Math.PI / 2 + 0.3, 1.1), r = pointAt(Math.PI / 2 - 0.3, 1.1);
  return [[-0.7, 14.6], [0.7, 14.6], [l.x, l.z], [r.x, r.z]];
})();
const LINE_N = 28;
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();

function lureEye(parent, x, y, z) {
  ink(parent, G.sphere(0.018, 8, 6), toon(0xffffff), { x, y, z, ow: 0.004 });
  ink(parent, G.sphere(0.01, 6, 4), toon(0x1c1410), { x: x * 1.15, y, z: z + 0.006, ow: 0 });
}
function buildHook(parent, y, z) {
  const metal = toon(0x5c6268);
  ink(parent, new THREE.TorusGeometry(0.022, 0.004, 4, 12, Math.PI * 1.3), metal, { y, z, ry: Math.PI / 2, rz: Math.PI * 0.85, ow: 0.003 });
  ink(parent, G.cyl(0.004, 0.004, 0.025, 4), metal, { y: y + 0.03, z, ow: 0.003 });
}
function buildLureMesh(scene) {
  const g = new THREE.Group();
  // superfície: popper vermelho e branco com olhos
  const surf = new THREE.Group();
  const surfMat = toon(0xe23b2e, { unique: true });
  ink(surf, G.sphere(0.06, 14, 10), surfMat, { sz: 1.6, ow: 0.008 });
  ink(surf, G.sphere(0.05, 12, 8), toon(0xf5f5f0), { y: 0.03, sy: 0.55, sz: 1.45, ow: 0.006 });
  ink(surf, G.cyl(0.045, 0.03, 0.03, 12), surfMat, { z: 0.09, rx: Math.PI / 2, ow: 0.005 });
  for (const s of [-1, 1]) lureEye(surf, s * 0.045, 0.02, 0.06);
  buildHook(surf, -0.07, -0.02);
  // afundante: colher prateada com faixa
  const sink = new THREE.Group();
  const sinkMat = toon(0xd8dde0, { unique: true });
  ink(sink, G.sphere(0.07, 14, 10), sinkMat, { sx: 0.6, sy: 0.22, sz: 1.3, ow: 0.007 });
  ink(sink, G.sphere(0.069, 12, 8), toon(0xf08a2a), { sx: 0.2, sy: 0.235, sz: 1.0, ow: 0 });
  buildHook(sink, -0.04, -0.09);
  g.add(surf, sink);
  g.scale.setScalar(2.2);
  scene.add(g);
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.15, 0.22, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false }));
  marker.renderOrder = 3; scene.add(marker);
  return { g, surf, sink, surfMat, sinkMat, marker };
}

export class Angler {
  constructor(game, slot, src, name) {
    this.game = game; this.slot = slot; this.src = src; this.name = name;
    this.color = PLAYER_COLORS[slot];
    this.profile = game.records.profile(name);
    this.model = new PlayerModel(game.scene, CHARACTERS[slot % CHARACTERS.length]);
    const [sx, sz] = SPAWNS[slot];
    this.model.pos.set(sx, groundHeight(sx, sz), sz);
    this.model.heading = slot < 2 ? Math.PI : Math.atan2(-sx * 0.3, -sz); // virado para o lago
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.1, 1000);
    this.camPos = new THREE.Vector3(sx, 4, sz + 7); this.camLook = new THREE.Vector3(sx, 1, sz - 4);
    this.camYaw = this.model.heading; this.camPitch = 0.28; this.camManualT = 0; this.camOffset = 0;
    this.fov = 55; this.shake = 0; this.biteZoom = 0;
    this.aim = new THREE.Mesh(new THREE.RingGeometry(0.7, 1, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: this.color.css, transparent: true, opacity: 0.8, depthWrite: false }));
    this.aim.renderOrder = 4; this.aim.visible = false; game.scene.add(this.aim);

    this.rented = {}; // id -> segundos restantes
    this.lureId = 'popper';
    const lm = buildLureMesh(game.scene);
    this.lureMesh = lm;
    this.lure = { pos: new THREE.Vector3(), type: 'surface', def: lureById('popper'), inWater: false, speed: 0, still: 0,
      claimedBy: null, twitches: [], dip: 0, owner: this };
    game.lures.push(this.lure);
    this.applyLure();

    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(LINE_N * 3), 3));
    this.line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0xf4f4f0, transparent: true, opacity: 0.85 }));
    this.line.frustumCulled = false;
    game.scene.add(this.line);

    this.mode = 'walk';
    this.fight = null; this.fly = null; this.chargeT = 0; this.power = 0;
    this.lineLen = 0; this.rodJerk = 0; this.tickT = 0; this.rumbleT = 0; this.msgT = 0; this.hintT = 0;
    this.caught = null; this.shopSel = 0;
    this.sessionBest = null; this.sessionCatches = 0;
    this.buildHud();
    this.applyRod();
  }

  // ------------------------------------------------------------ equipamento
  rod() { return rodById(this.profile.rod); }
  hasRod(id) { return this.profile.rods.includes(id) || (this.rented[id] > 0); }
  hasLure(id) { return this.profile.lures.includes(id) || (this.rented[id] > 0); }
  availableLures() { return LURES.filter(l => this.hasLure(l.id)); }
  applyRod() {
    if (!this.hasRod(this.profile.rod)) {
      const owned = RODS.filter(r => this.profile.rods.includes(r.id));
      this.profile.rod = owned[owned.length - 1].id;
    }
    this.model.setRodColor(this.rod().color);
  }
  applyLure() {
    if (!this.hasLure(this.lureId)) this.lureId = this.lure.type === 'sink' ? 'colher' : 'popper';
    const def = lureById(this.lureId);
    this.lure.def = def; this.lure.type = def.type;
    this.lureMesh.surf.visible = def.type === 'surface';
    this.lureMesh.sink.visible = def.type === 'sink';
    (def.type === 'surface' ? this.lureMesh.surfMat : this.lureMesh.sinkMat).color.setHex(def.color);
  }
  cycleLure() {
    const av = this.availableLures();
    const i = av.findIndex(l => l.id === this.lureId);
    this.lureId = av[(i + 1) % av.length].id;
    this.applyLure();
    this.msg(`🪝 ${this.lure.def.name}`, 1.2);
    this.game.sfx.menu();
  }
  tickRentals(dt) {
    for (const id in this.rented) {
      if (this.rented[id] <= 0) continue;
      this.rented[id] -= dt;
      if (this.rented[id] <= 0) {
        const it = rodById(id).id === id ? rodById(id) : lureById(id);
        this.msg(`Aluguel acabou: ${it.name}`, 2, 'warn');
        if (this.mode !== 'fight' && this.mode !== 'flying' && this.mode !== 'lure') { this.applyRod(); this.applyLure(); }
      }
    }
  }

  // ------------------------------------------------------------ HUD
  buildHud() {
    const el = this.hud = document.createElement('div');
    el.className = 'pview';
    el.style.setProperty('--pc', this.color.css);
    el.innerHTML = `
      <div class="ptag"><span class="pname"></span><span class="pmoney"></span></div>
      <div class="info"></div>
      <div class="power hidden"><div class="fill"></div></div>
      <div class="tension hidden">
        <div class="tbox"><div class="bar"><div class="fill"></div><div class="danger"></div></div></div>
        <div class="rodpad"><div class="rring"><span class="rarrow2">➤</span><span class="rstick"></span></div></div>
        <div class="reelhint hidden"></div>
      </div>
      <div class="speedlines hidden"></div><div class="bite hidden"><div class="bang">!</div><div class="bkey"></div></div>
      <div class="nib hidden">?</div>
      <div class="msg"></div>
      <div class="prompt hidden"></div>
      <div class="help"></div>
      <div class="panel catchp hidden"></div>
      <div class="panel shopp hidden"></div>`;
    const q = s => el.querySelector(s);
    this.ui = {
      name: q('.pname'), money: q('.pmoney'), info: q('.info'), power: q('.power'), powerFill: q('.power .fill'),
      tension: q('.tension'), tFill: q('.tension .bar .fill'), rodpad: q('.rodpad'), rarrow: q('.rarrow2'), rstick: q('.rstick'), reelhint: q('.reelhint'),
      bite: q('.bite'), speed: q('.speedlines'), bkey: q('.bkey'), nib: q('.nib'), msg: q('.msg'), prompt: q('.prompt'), help: q('.help'), catchP: q('.catchp'), shopP: q('.shopp'),
    };
    this.game.hudRoot.appendChild(el);
  }
  msg(text, dur = 2, cls = '') { this.ui.msg.textContent = text; this.ui.msg.className = 'msg show ' + cls; this.msgT = dur; }
  hint() { /* dicas longas removidas: o jogo mostra ícones */ }
  keyType() { return this.game.devices.typeOf(this.src); }

  updateHud(dt) {
    const u = this.ui, T = this.keyType();
    this.msgT -= dt; if (this.msgT <= 0) u.msg.classList.remove('show');
    u.name.textContent = `J${this.slot + 1} · ${this.name}`;
    u.money.textContent = `💰 ${this.profile.money}`;
    const rod = this.rod(), lure = this.lure.def;
    const rentTag = id => (this.rented[id] > 0 && !(this.profile.rods.includes(id) || this.profile.lures.includes(id))) ? ` <i>${fmtTime(this.rented[id])}</i>` : '';
    let info = `🎣 ${rod.name}${rentTag(rod.id)}<br>🪝 ${lure.name}${rentTag(lure.id)}`;
    if (this.mode === 'lure' || this.mode === 'fight') info += `<br>↔ ${this.lineLen.toFixed(0)} m${this.mode === 'lure' && lure.type === 'sink' ? ` · ↓ ${Math.max(0, -this.lure.pos.y).toFixed(1)} m` : ''}`;
    if (this.sessionBest) info += `<br>🏆 ${this.sessionBest.sp.name} ${fmtCm(this.sessionBest.lenCm)}`;
    if (info !== this._info) { u.info.innerHTML = info; this._info = info; }
    u.power.classList.toggle('hidden', this.mode !== 'charging');
    if (this.mode === 'charging') u.powerFill.style.width = (this.power * 100).toFixed(1) + '%';

    const f = this.fight;
    u.tension.classList.toggle('hidden', !f);
    if (f) {
      const t = Math.min(100, f.tension);
      u.tFill.style.width = t + '%';
      u.tFill.className = 'fill ' + (t > 82 ? 'red' : t > 55 ? 'yellow' : t < 12 ? 'slack' : 'green');
      // Seta: para onde empurrar o analógico (contra o peixe)
      // seta: para onde o peixe está indo (empurre o analógico para o mesmo lado)
      const hasNeed = (f.needX || f.needY) && f.phase !== 'jump';
      if (hasNeed) u.rarrow.style.transform = `rotate(${(Math.atan2(-f.needY, f.needX) * 180 / Math.PI).toFixed(0)}deg) translateX(42px)`;
      u.rarrow.className = 'rarrow2' + (hasNeed ? (f.rodState === 1 ? ' ok' : ' go') : '');
      u.rodpad.classList.toggle('wrong', f.rodState === -1);
      // hora de recolher: some a seta e aparece o botão; senão, só a seta
      const reelTime = (f.tired || f.slack) && f.phase !== 'jump';
      u.rodpad.style.visibility = reelTime || f.phase === 'jump' ? 'hidden' : '';
      // Aviso grande: segurar recolher (linha frouxa) ou soltar (salto / tensão no limite)
      let rh = '', rc = '';
      const st0 = this._st || {};
      if (f.phase === 'jump') { rh = `SALTO! SOLTE ${key(T, 'rod')}`; rc = 'bad'; }
      else if (reelTime) { rh = `RECOLHA ${key(T, 'reel', true)}`; rc = 'good'; }
      u.reelhint.classList.toggle('hidden', !rh);
      if (rh !== this._rh) { u.reelhint.innerHTML = rh; u.reelhint.className = 'reelhint ' + rc + (rh ? '' : ' hidden'); this._rh = rh; }
      const st = key(T, 'rod');
      if (st !== this._rs) { u.rstick.innerHTML = st; this._rs = st; }
    }
    const c = this.lure.claimedBy;
    const biting = this.mode === 'lure' && c && c.state === 'bite';
    u.bite.classList.toggle('hidden', !biting);
    u.speed.classList.toggle('hidden', !(biting || this.biteZoom > 0 || (this.fight && this.fight.time < 0.7)));
    if (biting) { const k = key(T, 'pull', true); if (k !== this._bk) { u.bkey.innerHTML = k; this._bk = k; } }
    u.nib.classList.toggle('hidden', !(this.mode === 'lure' && c && c.state === 'nibble' && this.nibFlash > 0));
    this.nibFlash = Math.max(0, (this.nibFlash || 0) - dt);

    const nearShop = this.mode === 'walk' && this.nearShop();
    u.prompt.classList.toggle('hidden', !nearShop);
    if (nearShop) { const h = `${key(T, 'interact')} 🏪 Loja`; if (h !== this._pr) { u.prompt.innerHTML = h; this._pr = h; } }

    const H = {
      walk: [['move', 'andar'], ['run', 'correr'], ['camera', 'câmera'], ['cast', 'segure: lançar'], ['swap', 'isca']],
      charging: [['move', 'mirar'], ['cast', 'solte: lançar'], ['cancel', 'cancelar']],
      flying: [],
      lure: biting ? [['pull', 'fisgar']] : [['rod', 'mover'], ['reel', 'recolher']],
      fight: this.fight && (this.fight.tired || this.fight.slack) ? [['reel', 'recolher']] : [['rod', 'mover']],
      shop: [['confirm', 'comprar/equipar'], ['alt', 'alugar 5 min'], ['back', 'sair']],
      caught: [['confirm', 'continuar']],
    }[this.mode] || [];
    const h = helpLine(T, H);
    if (h !== this._help) { u.help.innerHTML = h; this._help = h; }
  }
  nearShop() { return Math.hypot(this.model.pos.x - SHOP.x, this.model.pos.z - SHOP.z) < 3.4; }

  // ------------------------------------------------------------ ciclo
  update(dt, st) {
    this.lastRodX = st.moveX;
    this.tickRentals(dt);
    if (st.music) this.game.toggleMusic();
    switch (this.mode) {
      case 'walk': this.updateWalk(dt, st); break;
      case 'charging': this.updateCharging(dt, st); break;
      case 'flying': this.updateFlying(dt); break;
      case 'lure': this.updateLure(dt, st); break;
      case 'fight': this.updateFight(dt, st); break;
      case 'caught': this.updateCaught(dt, st); break;
      case 'shop': this.updateShop(dt, st); break;
    }
    this.updatePose(dt, st);
    this.model.update(dt);
    this.updateLureVisual();
    this.updateLine();
    this.updateCamera(dt, st);
    this.updateHud(dt);
  }

  updateWalk(dt, st) {
    const m = this.model;
    // Movimento relativo à câmera (padrão de jogos em 3ª pessoa)
    const fx = Math.sin(this.camYaw), fz = Math.cos(this.camYaw);
    let vx = fx * st.moveY - fz * st.moveX, vz = fz * st.moveY + fx * st.moveX;
    const mag = Math.min(1, Math.hypot(vx, vz));
    m.walking = mag * (st.run ? 1.6 : 1);
    if (mag > 0.05) {
      m.heading = lerpAngle(m.heading, Math.atan2(vx, vz), dt * 10);
      const inWater = waterDepth(m.pos.x, m.pos.z) > 0.15 && !onDock(m.pos.x, m.pos.z);
      const spd = (inWater ? (st.run ? 3.2 : 2.2) : (st.run ? 7.5 : 4.2)) * mag * dt;
      const nx = m.pos.x + vx / Math.hypot(vx, vz) * spd, nz = m.pos.z + vz / Math.hypot(vx, vz) * spd;
      if (isWalkable(nx, nz)) { m.pos.x = nx; m.pos.z = nz; }
      else if (isWalkable(nx, m.pos.z)) m.pos.x = nx;
      else if (isWalkable(m.pos.x, nz)) m.pos.z = nz;
    }
    m.pos.y += (groundHeight(m.pos.x, m.pos.z) - m.pos.y) * Math.min(1, dt * 12);
    if (st.swap) this.cycleLure();
    if (st.interact && this.nearShop()) { this.openShop(); return; }
    if (st.castPressed && !(this.src.kind === 'pad' && this.nearShop() && st.interact)) { this.mode = 'charging'; this.chargeT = 0; this.startAim(); }
  }

  castDist(power) { return 4 + power * (20 + this.rod().cast * 0.6); }

  castTarget(power) {
    const m = this.model, dist = this.castDist(power);
    return { x: m.pos.x + Math.sin(m.heading) * dist, z: m.pos.z + Math.cos(m.heading) * dist, dist };
  }

  // mira livre: começa à frente do pescador e o analógico leva o alvo para qualquer lugar dentro do alcance da linha
  startAim() {
    const m = this.model, d = Math.min(this.castDist(0.45), this.castDist(1));
    const h = this.camYaw;
    this.aimP = new THREE.Vector2(m.pos.x + Math.sin(h) * d, m.pos.z + Math.cos(h) * d);
    this.power = (d - this.castDist(0)) / (this.castDist(1) - this.castDist(0));
  }

  updateCharging(dt, st) {
    const m = this.model;
    m.walking = 0;
    this.chargeT += dt;
    // move o alvo relativo à câmera
    const fx = Math.sin(this.camYaw), fz = Math.cos(this.camYaw);
    const sp = 11 * dt;
    this.aimP.x += (fx * st.moveY - fz * st.moveX) * sp;
    this.aimP.y += (fz * st.moveY + fx * st.moveX) * sp;
    // limita ao alcance da linha (mín. e máx.)
    let dx = this.aimP.x - m.pos.x, dz = this.aimP.y - m.pos.z, d = Math.hypot(dx, dz) || 0.001;
    const dMin = this.castDist(0), dMax = this.castDist(1);
    const dc = Math.max(dMin, Math.min(dMax, d));
    if (dc !== d) { this.aimP.x = m.pos.x + dx / d * dc; this.aimP.y = m.pos.z + dz / d * dc; d = dc; }
    this.power = (d - dMin) / (dMax - dMin);
    // pescador e câmera viram para o alvo
    const want = Math.atan2(dx, dz);
    m.heading = lerpAngle(m.heading, want, dt * 12);
    if (this.camManualT <= 0) this.camYaw = lerpAngle(this.camYaw, want, dt * 2.5);
    const x = this.aimP.x, z = this.aimP.y;
    const ok = waterDepth(x, z) > 0.15 && !onDock(x, z);
    this.aim.visible = true;
    this.aim.position.set(x, Math.max(0.04, terrainHeight(x, z) + 0.05), z);
    this.aim.scale.setScalar(0.7 + this.power * 0.5 + Math.sin(this.chargeT * 8) * 0.05);
    if (this.aim.material && this.aim.material.color) this.aim.material.color.set(ok ? this.color.css : '#ff4a3a');
    if (st.cancel) { this.mode = 'walk'; this.aim.visible = false; return; }
    if (!st.castHeld) { this.aim.visible = false; this.doCast(); }
  }

  doCast() {
    const m = this.model, rod = this.rod();
    // cai perto do alvo (um pouco de erro quanto mais longe)
    const err = 0.3 + this.power * 0.9, ea = Math.random() * Math.PI * 2, er = Math.random() * err;
    const tx = this.aimP.x + Math.cos(ea) * er, tz = this.aimP.y + Math.sin(ea) * er;
    const dist = Math.hypot(tx - m.pos.x, tz - m.pos.z);
    m.tipWorld(tmp);
    this.fly = { from: tmp.clone(), to: new THREE.Vector3(tx, 0.02, tz), t: 0, dur: 0.55 + dist / 45, h: 2 + dist * 0.18, delay: 0.14 };
    this.mode = 'flying';
    m.playCast();
    this.lure.claimedBy = null; this.lure.inWater = false;
    this.game.sfx.whoosh();
  }

  updateFlying(dt) {
    const f = this.fly;
    // espera a vara chicotear para a frente antes de soltar a isca
    if (f.delay > 0) { f.delay -= dt; this.model.tipWorld(f.from); this.lure.pos.copy(f.from); return; }
    f.t += dt;
    const s = Math.min(1, f.t / f.dur);
    this.lure.pos.lerpVectors(f.from, f.to, s);
    this.lure.pos.y += f.h * 4 * s * (1 - s);
    if (s < 1) return;
    const { x, z } = f.to;
    if (onDock(x, z) || waterDepth(x, z) < 0.15) {
      this.msg('Fora d\'água!', 1.5, 'warn');
      this.mode = 'walk';
      return;
    }
    const L = this.lure;
    L.inWater = true; L.side = 0; L.pos.set(x, 0.02, z); L.still = 0; L.speed = 0; L.twitches.length = 0; L.dip = 0;
    this.game.fx.splash(x, z, 0.5); this.game.sfx.splash(0.45);
    for (const fish of this.game.fishes) fish.onSplash(L);
    this.mode = 'lure';
  }

  recall(text) {
    const L = this.lure;
    if (L.claimedBy && L.claimedBy.state !== 'hooked') L.claimedBy.giveUp(3);
    L.claimedBy = null; L.inWater = false;
    this.mode = 'walk';
    if (text) this.msg(text, 1.5);
  }

  updateLure(dt, st) {
    const L = this.lure, P = this.model.pos, g = this.game;
    let dx = P.x - L.pos.x, dz = P.z - L.pos.z;
    const d = Math.hypot(dx, dz) || 0.001;
    const px = L.pos.x, pz = L.pos.z;
    const biter = L.claimedBy && L.claimedBy.state === 'bite' ? L.claimedBy : null;
    const reel = st.reel * this.rod().reel;
    if (biter) { L.pos.x -= dx / d * 0.35 * dt; L.pos.z -= dz / d * 0.35 * dt; }
    else if (reel > 0.02) { const step = 3.6 * reel * dt; L.pos.x += dx / d * step; L.pos.z += dz / d * step; }
    // analógico: esquerda/direita desvia a isca para os lados (zigue-zague) enquanto ela vem para o pescador
    const sx = Math.abs(st.moveX) > 0.12 ? st.moveX : 0;
    L.side = (L.side || 0) + (sx * 0.8 - (L.side || 0)) * Math.min(1, dt * 2.5);
    if (!biter && Math.abs(L.side) > 0.02) {
      const rx = -dz / d, rz = dx / d; // perpendicular à linha (direita de quem olha para a isca)
      const nx = L.pos.x - rx * L.side * dt, nz = L.pos.z - rz * L.side * dt;
      if (waterDepth(nx, nz) > 0.15 && !onDock(nx, nz)) { L.pos.x = nx; L.pos.z = nz; }
      // puxar para o lado também traz a isca um pouco para perto
      const pull = Math.abs(L.side) * 2.1 * dt;
      L.pos.x += dx / d * pull; L.pos.z += dz / d * pull;
    }
    const sm = Math.abs(L.side);
    const moveK = Math.max(reel, !biter && sm > 0.1 ? Math.min(1, sm / 0.8) * 0.6 : 0);
    const wd = waterDepth(L.pos.x, L.pos.z);
    if (L.type === 'surface') {
      let y = 0.02 + Math.sin(g.time * 2.3 + this.slot) * 0.008;
      if (moveK > 0.02 && !biter) y -= 0.03 * moveK;
      y -= L.dip * 0.06;
      if (biter) y = -0.25 + Math.sin(g.time * 30) * 0.05;
      L.pos.y = y;
    } else {
      if (biter) L.pos.y += Math.sin(g.time * 30) * 0.01;
      else if (moveK > 0.02) L.pos.y += 0.55 * moveK * dt;
      else L.pos.y -= 0.9 * dt;
      L.pos.y -= L.dip * 0.3 * dt;
      L.pos.y = Math.max(-(wd - 0.12), Math.min(-0.08, L.pos.y));
    }
    L.dip = Math.max(0, L.dip - dt * 3);
    const moved = Math.hypot(L.pos.x - px, L.pos.z - pz) / Math.max(dt, 1e-4);
    const kv = Math.min(1, dt * 6), idt = 1 / Math.max(dt, 1e-4);
    L.vx = (L.vx || 0) + ((L.pos.x - px) * idt - (L.vx || 0)) * kv; L.vz = (L.vz || 0) + ((L.pos.z - pz) * idt - (L.vz || 0)) * kv;
    if (!L.skipSpeed) L.speed += (moved - L.speed) * Math.min(1, dt * 6);
    L.skipSpeed = false;
    if (L.speed < 0.15) L.still += dt; else L.still = 0;

    if (reel > 0.02 && !biter) {
      this.tickT -= dt * reel;
      if (this.tickT <= 0) { this.tickT = 0.07; g.sfx.tick(); }
    }
    if (st.pull) { this.handlePull(); L.skipSpeed = true; }
    if (this.mode !== 'lure') return;
    if (st.cancel) { this.recall(); return; }
    this.lineLen = Math.hypot(P.x - L.pos.x, P.z - L.pos.z);
    if (this.lineLen < 2.3 || wd < 0.06) this.recall();
  }

  handlePull() {
    const L = this.lure, f = L.claimedBy, g = this.game;
    this.rodJerk = 1;
    if (f && f.state === 'bite') { this.hookFish(f); return; }
    if (f && f.state === 'nibble') {
      if (Math.random() < 0.4 + f.sp.wariness * 0.45) { f.giveUp(12); this.msg('Cedo demais!', 1.6, 'bad'); g.sfx.fail(); }
      else { this.msg('Calma...', 1.2, 'warn'); f.nibblesLeft++; f.timer = 0.8; }
    }
    // Puxão: a isca dá um salto em direção ao pescador
    const P = this.model.pos;
    const dx = P.x - L.pos.x, dz = P.z - L.pos.z, d = Math.hypot(dx, dz) || 1;
    L.pos.x += dx / d * 0.6; L.pos.z += dz / d * 0.6;
    if (L.type === 'sink') L.pos.y = Math.min(-0.08, L.pos.y + 0.45);
    L.twitches.push(g.time);
    if (L.twitches.length > 8) L.twitches.shift();
    g.fx.ripple(L.pos.x, L.pos.z, 0.35, 0.9);
    g.sfx.twitch();
    for (const fish of g.fishes) fish.onTwitch(L, g.time);
  }

  hookFish(f) {
    const P = this.model.pos, g = this.game;
    this.fight = new Fight(f, P, Math.hypot(this.lure.pos.x - P.x, this.lure.pos.z - P.z), this.rod(), {
      onWake: (fish, k) => {
        const back = fish.vis * 0.5;
        g.fx.ripple(fish.pos.x - Math.sin(fish.heading) * back, fish.pos.z - Math.cos(fish.heading) * back, (0.25 + fish.vis * 0.5) * k, 1.8);
      },
      onThrash: (fish, k) => { g.fx.splash(fish.pos.x, fish.pos.z, k * (0.4 + fish.vis)); if (Math.random() < 0.5) g.sfx.plop(); },
      onBolt: (fish, again) => { this.msg(again ? 'Voltou a brigar!' : 'Ainda forte!', 1.4, 'warn'); g.devices.rumble(this.src, 0.7, 0.6, 250); this.shake = Math.max(this.shake, 0.5); },
      onTired: () => { this.msg('Cansou!', 1.2, 'good'); g.devices.rumble(this.src, 0.3, 0, 120); g.sfx.menu(); },
      onJump: (fish, start) => {
        g.fx.splash(fish.pos.x, fish.pos.z, 0.6 + fish.vis * 1.5); g.sfx.splash(0.5 + fish.vis);
        if (start) { this.msg('Salto! Solte!', 1.2, 'warn'); this.shake = Math.max(this.shake, 0.6); g.devices.rumble(this.src, 0.5, 0.8, 200); }
      },
    });
    this.mode = 'fight';
    if (this.lure.chasers) { for (const c of this.lure.chasers) if (c !== f) c.giveUp(4, f.pos); this.lure.chasers.clear(); }
    this.msg('Fisgou!', 1.2, 'good'); this.shake = 1;
    g.sfx.hookset(); g.devices.rumble(this.src, 0.8, 1, 300);
    g.fx.splash(f.pos.x, f.pos.z, 1);
  }

  updateFight(dt, st) {
    const fi = this.fight, g = this.game;
    this._st = st;
    const res = fi.update(dt, { reel: st.reel, rodX: st.moveX, rodY: st.moveY, camYaw: this.camYaw });
    this._lastSlack = fi.slack || fi.tension < 12;
    const f = fi.fish, m = this.model;
    m.heading = lerpAngle(m.heading, Math.atan2(f.pos.x - m.pos.x, f.pos.z - m.pos.z), dt * 2.5);
    f.mouth(this.lure.pos);
    this.lineLen = fi.L;
    this.tickT -= dt;
    if (fi.payout > 0.002 && this.tickT <= 0) { this.tickT = 0.04; g.sfx.drag(); }
    else if (st.reel > 0.02 && this.tickT <= 0) { this.tickT = 0.07 / st.reel; g.sfx.tick(); }
    this.rumbleT -= dt;
    if (this.rumbleT <= 0) {
      this.rumbleT = 0.12;
      const t = fi.tension / 100;
      if (t > 0.15) g.devices.rumble(this.src, Math.min(1, t * 0.6), t > 0.8 ? (t - 0.8) * 4 : 0, 140);
    }
    if (res === 'caught') this.onCaught(f);
    else if (res) this.endFight(res);
  }

  endFight(reason) {
    const f = this.fight.fish, g = this.game;
    this.fight = null;
    f.state = 'wander'; f.lure = this.lure; f.pitch = 0;
    f.giveUp(30);
    this.lure.inWater = false; this.lure.claimedBy = null;
    this.mode = 'walk';
    if (reason === 'snap') { this.msg('Arrebentou! 💥', 2.2, 'bad'); g.sfx.snap(); g.devices.rumble(this.src, 1, 1, 220); this.shake = 1.2; }
    else if (reason === 'lineout') { this.msg('Linha acabou! 💥', 2.2, 'bad'); g.sfx.snap(); }
    else { this.msg(this._lastSlack ? 'Escapou! Linha frouxa' : 'Escapou!', 2.2, 'bad'); g.sfx.fail(); }
  }

  onCaught(f) {
    const g = this.game;
    this.fight = null; this.mode = 'caught';
    g.removeFish(f);
    f.state = 'caught';
    this.lure.inWater = false; this.lure.claimedBy = null;
    this.caught = f;
    const res = g.records.add(f, this.name);
    let coins = fishValue(f);
    if (res.speciesRecord && !res.first) coins += 30;
    if (res.lakeRecord) coins += 50;
    this.profile.money += coins;
    this.profile.catches = (this.profile.catches || 0) + 1;
    this.profile.best = Math.max(this.profile.best || 0, f.lenCm);
    g.records.save();
    this.sessionCatches++;
    if (!this.sessionBest || f.lenCm > this.sessionBest.lenCm) this.sessionBest = { sp: f.sp, lenCm: f.lenCm };
    g.sfx.fanfare(res.speciesRecord || res.lakeRecord); g.devices.rumble(this.src, 0.4, 0.6, 300);
    setTimeout(() => g.sfx.coin(), 700);
    const badges = [];
    if (res.lakeRecord) badges.push('<div class="badge gold">🏆 NOVO RECORDE DO LAGO!</div>');
    else if (res.rankPos >= 0 && res.rankPos < 10) badges.push(`<div class="badge">Entrou no ranking: ${res.rankPos + 1}º lugar</div>`);
    if (res.first) badges.push('<div class="badge new">Nova espécie no caderno!</div>');
    else if (res.speciesRecord) badges.push(`<div class="badge">Recorde da espécie! (antes: ${fmtCm(res.prevBest)})</div>`);
    const sb = g.records.data.species[f.sp.id];
    this.ui.catchP.innerHTML = `
      <div class="ctitle">${f.sp.legendary ? '✨ LENDÁRIO! ✨' : 'Peixe fisgado!'}</div>
      <div class="cname">${f.sp.name}</div>
      <div class="csize">${fmtCm(f.lenCm)}</div>
      <div class="cweight">${fmtWeight(f.weightKg)}</div>
      ${badges.join('')}
      <div class="cdesc">${f.sp.desc}</div>
      <div class="cbest">Recorde da espécie: ${fmtCm(sb.best)} (${sb.holder})</div>
      <div class="ccoins">+ 💰 ${coins}</div>
      <div class="cfoot">${key(this.keyType(), 'confirm')} continuar</div>`;
    this.ui.catchP.classList.remove('hidden');
    g.onRankingChanged();
  }

  updateCaught(dt, st) {
    const f = this.caught, m = this.model;
    const fx = Math.sin(m.heading), fz = Math.cos(m.heading);
    // segura o peixe na mão esquerda, na frente do corpo
    f.pos.set(m.pos.x + fx * 0.5 + fz * 0.12, m.pos.y + m.holdY + Math.sin(this.game.time * 3) * 0.02, m.pos.z + fz * 0.5 - fx * 0.12);
    f.heading = m.heading + Math.PI / 2; f.pitch = 0; f.speed = 0.3;
    f.render(dt);
    if (st.confirm) {
      this.ui.catchP.classList.add('hidden');
      this.game.fx.splash(m.pos.x + fx * 2.5, m.pos.z + fz * 2.5, 0.6);
      this.game.sfx.splash(0.4);
      this.game.releaseFish(f);
      this.caught = null; this.mode = 'walk';
    }
  }

  // ------------------------------------------------------------ loja
  shopItems() { return [...RODS.map(r => ({ kind: 'rod', it: r })), ...LURES.map(l => ({ kind: 'lure', it: l }))]; }
  openShop() { this.mode = 'shop'; this.shopSel = 0; this.renderShop(); this.game.sfx.menu(); }
  renderShop() {
    const items = this.shopItems(), p = this.profile;
    const T = this.keyType();
    const rows = items.map((e, i) => {
      const it = e.it, owned = e.kind === 'rod' ? p.rods.includes(it.id) : p.lures.includes(it.id);
      const rent = this.rented[it.id] > 0;
      const equipped = e.kind === 'rod' ? p.rod === it.id : this.lureId === it.id;
      let status;
      if (equipped) status = '<span class="st eq">EQUIPADO</span>';
      else if (owned) status = '<span class="st own">SEU</span>';
      else if (rent) status = `<span class="st rent">ALUGADO ${fmtTime(this.rented[it.id])}</span>`;
      else status = `<span class="st price">💰${it.price}</span> <span class="st rentp">aluguel 💰${it.rent}</span>`;
      const head = i === 0 ? '<div class="shead">VARAS</div>' : i === RODS.length ? '<div class="shead">ISCAS</div>' : '';
      return `${head}<div class="srow ${i === this.shopSel ? 'sel' : ''}"><div class="sname">${it.name} ${e.kind === 'lure' ? `<small>(${it.type === 'surface' ? 'superfície' : 'afundante'})</small>` : ''}</div>${status}<div class="sdesc">${it.desc}</div></div>`;
    }).join('');
    this.ui.shopP.innerHTML = `<div class="stitle">🏪 Loja do Lago <span class="smoney">💰 ${p.money}</span></div><div class="slist">${rows}</div>
      <div class="sfoot">${helpLine(T, [['confirm', 'comprar/equipar'], ['alt', 'alugar 5 min'], ['back', 'sair']])}</div>`;
    this.ui.shopP.classList.remove('hidden');
    const sel = this.ui.shopP.querySelector('.srow.sel');
    if (sel) sel.scrollIntoView({ block: 'nearest' });
  }
  updateShop(dt, st) {
    const items = this.shopItems(), g = this.game, p = this.profile;
    this._shopRefresh = (this._shopRefresh || 0) - dt;
    let dirty = this._shopRefresh <= 0;
    if (dirty) this._shopRefresh = 1;
    if (st.up) { this.shopSel = (this.shopSel + items.length - 1) % items.length; dirty = true; g.sfx.menu(); }
    if (st.down) { this.shopSel = (this.shopSel + 1) % items.length; dirty = true; g.sfx.menu(); }
    const e = items[this.shopSel], it = e.it;
    const owned = e.kind === 'rod' ? p.rods.includes(it.id) : p.lures.includes(it.id);
    const usable = owned || this.rented[it.id] > 0;
    if (st.confirm) {
      if (usable) this.equip(e);
      else if (p.money >= it.price) {
        p.money -= it.price;
        (e.kind === 'rod' ? p.rods : p.lures).push(it.id);
        g.records.save();
        this.equip(e); g.sfx.coin();
        this.msg('Comprado!', 1.5, 'good');
      } else { g.sfx.deny(); this.msg('Sem dinheiro 💰', 1.5, 'bad'); }
      dirty = true;
    } else if (st.alt) {
      if (owned) { this.msg('Já é seu', 1.2); }
      else if (p.money >= it.rent) {
        p.money -= it.rent; g.records.save();
        this.rented[it.id] = (this.rented[it.id] > 0 ? this.rented[it.id] : 0) + RENT_SECONDS;
        this.equip(e); g.sfx.coin();
        this.msg('Alugado 5 min', 1.5, 'good');
      } else { g.sfx.deny(); this.msg('Sem dinheiro 💰', 1.5, 'bad'); }
      dirty = true;
    }
    if (st.back || st.pause) { this.ui.shopP.classList.add('hidden'); this.mode = 'walk'; return; }
    if (dirty) this.renderShop();
  }
  equip(e) {
    if (e.kind === 'rod') { this.profile.rod = e.it.id; this.applyRod(); }
    else { this.lureId = e.it.id; this.applyLure(); }
    this.game.records.save();
  }

  // ------------------------------------------------------------ visual
  updatePose(dt, st) {
    this.rodJerk = Math.max(0, this.rodJerk - dt * 5);
    const pz = this.model.pose, m = this.model;
    pz.roll = 0; pz.yaw = 0; pz.lift = 0;
    m.anim = this.mode; m.holdTarget = null;
    m.crankSpeed = (this.mode === 'lure' || this.mode === 'fight') ? st.reel : 0;
    switch (this.mode) {
      case 'walk': case 'shop': pz.pitch = 0.75; pz.bend = 0.05; break;
      case 'charging': pz.pitch = 1.4 + this.power * 0.8; pz.bend = 0.05 + this.power * 0.15; pz.lift = 1; pz.yaw = -0.25; break;
      case 'flying': pz.pitch = 0.3; pz.bend = 0.25; break;
      case 'lure': {
        const want = Math.atan2(this.lure.pos.x - m.pos.x, this.lure.pos.z - m.pos.z);
        pz.yaw = Math.max(-0.8, Math.min(0.8, wrapAngle(want - m.heading)));
        const biting = this.lure.claimedBy && (this.lure.claimedBy.state === 'bite');
        pz.pitch = 0.6 + this.rodJerk * 0.7;
        pz.yaw = Math.max(-0.9, Math.min(0.9, pz.yaw - st.moveX * 0.5)); pz.roll = -st.moveX * 0.25;
        pz.bend = 0.08 + (biting ? 0.45 : 0) + st.reel * 0.1;
        break;
      }
      case 'fight': {
        pz.pitch = 0.95 + this.rodJerk * 0.3;
        pz.yaw = -st.moveX * 1.05; pz.roll = -st.moveX * 0.4; pz.pitch += st.moveY * 0.3;
        pz.bend = 0.15 + Math.min(100, this.fight ? this.fight.tension : 0) / 100 * 1.3;
        break;
      }
      case 'caught': pz.pitch = 1.2; pz.yaw = -0.5; pz.bend = 0; if (this.caught) m.holdTarget = this.caught.pos; break;
    }
    if (this.mode !== 'walk') m.walking = 0;
  }

  updateLureVisual() {
    const L = this.lure, lm = this.lureMesh, m = this.model;
    if (this.mode === 'walk' || this.mode === 'charging' || this.mode === 'shop' || this.mode === 'caught') {
      m.tipWorld(L.pos); L.pos.y -= 0.45;
    }
    lm.g.position.copy(L.pos);
    lm.g.rotation.y = Math.atan2(m.pos.x - L.pos.x, m.pos.z - L.pos.z);
    lm.g.visible = this.mode !== 'fight';
    const showMarker = this.mode === 'lure' && L.type === 'sink' && L.pos.y < -0.25;
    lm.marker.visible = showMarker;
    if (showMarker) { lm.marker.position.set(L.pos.x, 0.035, L.pos.z); lm.marker.scale.setScalar(1 + Math.sin(this.game.time * 4) * 0.15); }
  }

  updateLine() {
    this.model.tipWorld(tmp);
    const end = this.lure.pos;
    const dist = tmp.distanceTo(end);
    let tension01 = 1;
    if (this.mode === 'lure') tension01 = this.lure.claimedBy && this.lure.claimedBy.state === 'bite' ? 0.9 : 0.25;
    else if (this.mode === 'fight') tension01 = Math.min(1, this.fight.tension / 40);
    else if (this.mode === 'flying') tension01 = 0.6;
    const sag = (1 - tension01) * Math.min(2.5, dist * 0.07);
    const arr = this.line.geometry.attributes.position.array;
    for (let i = 0; i < LINE_N; i++) {
      const s = i / (LINE_N - 1);
      arr[i * 3] = tmp.x + (end.x - tmp.x) * s;
      arr[i * 3 + 1] = tmp.y + (end.y - tmp.y) * s - sag * 4 * s * (1 - s);
      arr[i * 3 + 2] = tmp.z + (end.z - tmp.z) * s;
    }
    this.line.geometry.attributes.position.needsUpdate = true;
  }

  updateCamera(dt, st) {
    const m = this.model, c = this.camera, g = this.game;
    // Controle manual da câmera (analógico direito / mouse / setas)
    if (st && this.mode !== 'caught' && this.mode !== 'shop') {
      this.camYaw -= st.camX * 2.6 * dt;
      this.camPitch = Math.max(-0.1, Math.min(1.1, this.camPitch + st.camY * 1.6 * dt));
      if (st.manualCam) this.camManualT = 1.8;
    }
    this.camManualT -= dt;
    const want = tmp, look = tmp2;
    let fov = 55, dist = 6.5, lookAhead = 0;
    const tgt = new THREE.Vector3(m.pos.x, m.pos.y + 1.5, m.pos.z);
    if (this.mode === 'caught') {
      const fx = Math.sin(m.heading), fz = Math.cos(m.heading);
      const vis = this.caught ? this.caught.vis : 0.3, d = 1.3 + vis * 2.6;
      want.set(m.pos.x + fx * (d + 0.6) - fz * d * 0.3, m.pos.y + 1.25, m.pos.z + fz * (d + 0.6) + fx * d * 0.3);
      look.set(m.pos.x + fx * 0.45 + fz * d * 0.12, m.pos.y + 1.05, m.pos.z + fz * 0.45 - fx * d * 0.12);
      this.camYaw = Math.atan2(look.x - want.x, look.z - want.z);
    } else if (this.mode === 'shop') {
      const fx = Math.sin(m.heading), fz = Math.cos(m.heading);
      want.set(m.pos.x - fx * 4, m.pos.y + 2.6, m.pos.z - fz * 4);
      look.set(SHOP.x, terrainHeight(SHOP.x, SHOP.z) + 1.5, SHOP.z);
    } else {
      let pitch = this.camPitch;
      if (this.mode === 'lure') {
        // câmera da isca: baixa sobre a água, atrás da isca, olhando para longe do pescador
        const L = this.lure.pos;
        const away = Math.atan2(L.x - m.pos.x, L.z - m.pos.z);
        if (st && st.manualCam) this.camOffset = Math.max(-1.3, Math.min(1.3, this.camOffset - st.camX * 2.2 * dt));
        else if (this.camManualT <= 0) this.camOffset *= Math.exp(-dt * 1.2);
        this.camYaw = lerpAngle(this.camYaw, away + this.camOffset, dt * 5);
        const fx = Math.sin(this.camYaw), fz = Math.cos(this.camYaw);
        const biting = this.lure.claimedBy && this.lure.claimedBy.state === 'bite';
        const zoom = biting || this.biteZoom > 0;
        // isca afundada: a câmera sobe e olha para baixo, para dentro da água, acompanhando a isca
        const deep = Math.max(0, -L.y - 0.3);
        this.camDeep = (this.camDeep || 0) + (deep - (this.camDeep || 0)) * Math.min(1, dt * 2);
        const dp = this.camDeep;
        const back = (zoom ? 3.4 : 4.8) - Math.min(1.6, dp * 0.45), up = (zoom ? 1.6 : 2.3) + dp * 0.55;
        want.set(L.x - fx * back, up, L.z - fz * back);
        const ahead = (zoom ? 0.3 : 1.4) * Math.max(0, 1 - dp * 0.5);
        look.set(L.x + fx * ahead, -0.15 - dp * 0.85, L.z + fz * ahead);
        fov = zoom ? 36 : 52;
        this.camSway = 0;
      } else if (this.mode === 'flying' || this.mode === 'fight') {
        // Estilo clássico: câmera logo atrás do ombro do pescador, olhando para a isca/peixe
        const L = this.lure.pos;
        const ld = Math.hypot(L.x - m.pos.x, L.z - m.pos.z);
        const toL = Math.atan2(L.x - m.pos.x, L.z - m.pos.z);
        if (st && st.manualCam) this.camOffset = Math.max(-1.2, Math.min(1.2, this.camOffset - st.camX * 2.2 * dt));
        else if (this.camManualT <= 0) this.camOffset *= Math.exp(-dt * 1.5);
        let back = 3.9, up = 2.4, side = 1.2, lookK = 1;
        if (this.mode === 'fight' && this.fight) {
          const fi = this.fight;
          back = 3.1; up = 2.25; lookK = 0.8;
          // a câmera desliza para o lado oposto à corrida, para ver o peixe atravessando a tela
          this.camSway = (this.camSway || 0) + ((-fi.lateral * 0.5) - (this.camSway || 0)) * Math.min(1, dt * 1.5);
          side = 0.8 + this.camSway * 0.6;
          fov = 56 + Math.min(100, fi.tension) * 0.08;
          this.shake = Math.max(this.shake, Math.pow(Math.min(100, fi.tension) / 100, 2) * 0.3);
          if (fi.phase === 'jump') fov = 38;

        } else {
          this.camSway = 0;
          if (this.biteZoom > 0) fov = 40;
        }
        const yaw = toL + this.camOffset;
        this.camYaw = lerpAngle(this.camYaw, yaw, dt * 4);
        const fx = Math.sin(this.camYaw), fz = Math.cos(this.camYaw);
        const rx = -fz, rz = fx; // direita
        want.set(m.pos.x - fx * back + rx * side, m.pos.y + up, m.pos.z - fz * back + rz * side);
        // olha para a isca (ou peixe), um pouco acima da água
        const lt = Math.min(1, lookK);
        look.set(m.pos.x + (L.x - m.pos.x) * lt, (Math.max(L.y, -0.3) + 0.2) * lt + (m.pos.y + 1) * (1 - lt), m.pos.z + (L.z - m.pos.z) * lt);
        if (ld < 2) look.set(m.pos.x + fx * 4, 0, m.pos.z + fz * 4);
      } else {
        // andar: câmera próxima em terceira pessoa
        dist = 5.4;
        const fx = Math.sin(this.camYaw), fz = Math.cos(this.camYaw);
        want.set(tgt.x - fx * Math.cos(pitch) * dist, tgt.y + Math.sin(pitch) * dist + 0.2, tgt.z - fz * Math.cos(pitch) * dist);
        look.set(tgt.x + fx * 2.5, tgt.y - 0.1, tgt.z + fz * 2.5);
      }
    }
    this.biteZoom = Math.max(0, this.biteZoom - dt);
    if (this.mode !== this._camMode) { if (this.mode === 'fight' || (this._camMode === 'fight')) this.camCut = true; this._camMode = this.mode; }
    const k = this.camCut ? 1 : 1 - Math.exp(-dt * (this.mode === 'walk' || this.mode === 'charging' ? 12 : this.mode === 'lure' ? 3.5 : 5));
    this.camPos.lerp(want, k); this.camLook.lerp(look, this.camCut ? 1 : 1 - Math.exp(-dt * 7)); this.camCut = false;
    const gh = Math.max(terrainHeight(this.camPos.x, this.camPos.z), 0) + 0.5;
    if (this.camPos.y < gh) this.camPos.y = gh;
    c.position.copy(this.camPos);
    // tremor
    this.shake = Math.max(0, this.shake - dt * 1.5);
    if (this.shake > 0.01) {
      const a = this.shake * 0.12, t = g.time * 40;
      c.position.x += Math.sin(t) * a; c.position.y += Math.sin(t * 1.3 + 1) * a; c.position.z += Math.cos(t * 0.9) * a;
    }
    c.lookAt(this.camLook);
    this.fov += (fov - this.fov) * Math.min(1, dt * 4);
    if (Math.abs(c.fov - this.fov) > 0.05) { c.fov = this.fov; c.updateProjectionMatrix(); }
  }

  // Eventos de peixe vindos do jogo
  onApproach() {}
  onNibble(f) { const L = this.lure; L.dip = 1; this.nibFlash = 0.35; this.game.fx.ripple(L.pos.x, L.pos.z, 0.4, 0.9); this.game.sfx.plop(); this.game.devices.rumble(this.src, 0.3, 0, 80); }
  onBite(f) { const L = this.lure; L.dip = 2; this.biteZoom = 0.6; this.shake = 0.5; this.game.fx.splash(L.pos.x, L.pos.z, 0.6 + f.vis); this.game.sfx.bite(); this.game.devices.rumble(this.src, 0.8, 1, 350); }
  onMiss() { this.msg('Soltou...', 1.5, 'warn'); }
  onWary() {}

  dispose() {
    const g = this.game;
    if (this.fight) { this.fight.fish.state = 'wander'; this.fight.fish.giveUp(5); }
    if (this.caught) g.releaseFish(this.caught);
    this.model.dispose(); g.scene.remove(this.aim); g.scene.remove(this.line); g.scene.remove(this.lureMesh.g); g.scene.remove(this.lureMesh.marker);
    g.lures.splice(g.lures.indexOf(this.lure), 1);
    this.hud.remove();
  }
}

export function fmtTime(s) { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
