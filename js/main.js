import * as THREE from 'three';
import { buildWorld } from './world.js';
import { SPECIES, pickSpecies } from './species.js';
import { Fish } from './fish.js';
import { Devices, PAD_NAMES } from './input.js';
import { key } from './glyphs.js';
import { Sfx } from './audio.js';
import { Effects } from './effects.js';
import { Records, fmtCm, fmtWeight } from './records.js';
import { Angler, PLAYER_COLORS } from './angler.js';

const $ = id => document.getElementById(id);
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.setScissorTest(true);

const scene = new THREE.Scene();
const world = buildWorld(scene, renderer);
const overviewCam = new THREE.PerspectiveCamera(50, 1, 0.1, 1000);

const game = {
  scene, renderer, time: 0,
  fishes: [], lures: [], anglers: [], respawns: [],
  fx: new Effects(scene), sfx: new Sfx(), devices: new Devices(canvas), records: new Records(),
  hudRoot: $('huds'),
  state: 'lobby', overlay: null,
  removeFish(f) { const i = this.fishes.indexOf(f); if (i >= 0) this.fishes.splice(i, 1); },
  releaseFish(f) {
    f.dispose();
    this.respawns.push({ t: f.sp.legendary ? 150 : 15 + Math.random() * 15, legendary: !!f.sp.legendary });
  },
  onRankingChanged() { renderRankingMini(); },
  toggleMusic() { const on = this.sfx.toggleMusic(); toast(on ? 'Música ligada' : 'Música desligada'); },
};

// Eventos de peixe -> dono da isca
const fishCtx = {
  onApproach: (f, l) => l.owner.onApproach(f),
  onNibble: (f, l) => l.owner.onNibble(f),
  onBite: (f, l) => l.owner.onBite(f),
  onMiss: (f, l) => l.owner.onMiss(f),
  onWary: (f, l) => l.owner.onWary(f),
  onWake: f => game.fx.ripple(f.pos.x + Math.sin(f.heading) * f.vis * 0.4, f.pos.z + Math.cos(f.heading) * f.vis * 0.4, 0.25 + f.vis * 0.6, 1.1),
};

function spawnFish(sp) { const f = new Fish(sp, scene); game.fishes.push(f); return f; }
for (let i = 0; i < 22; i++) spawnFish(pickSpecies());
spawnFish(SPECIES.find(s => s.legendary));

// ------------------------------------------------------------ Lobby
const slots = [null, null, null, null]; // { src, name }
const savedNames = JSON.parse(localStorage.getItem('pdl-names') || '[]');
// celular/tablet: 1 jogador com controles na tela
const MOBILE = game.devices.isTouch;
if (MOBILE) { document.body.classList.add('mobile'); document.querySelector('#lobby .sub').textContent = 'Lance, provoque, fisgue no tempo certo e vença o peixe na luta. Gire o celular deitado e use os controles na tela.'; slots[0] = { src: { kind: 'touch' }, name: savedNames[0] || 'Jogador 1' }; }

function srcEq(a, b) { return a && b && a.kind === b.kind && (a.kind === 'kb' || a.kind === 'touch' || a.index === b.index); }
function renderLobby() {
  const el = $('slots');
  el.innerHTML = slots.map((s, i) => {
    const c = PLAYER_COLORS[i].css;
    if (!s) return `<div class="slot empty" style="--pc:${c}"><div class="snum">J${i + 1}</div><div class="sjoin">🎮 aperte qualquer botão<br>⌨️ ou ENTER</div></div>`;
    const prof = game.records.profile(s.name);
    const t = game.devices.typeOf(s.src);
    const dev = s.src.kind === 'touch' ? '📱 Controles na tela' : s.src.kind === 'kb' ? '⌨️ Teclado + mouse' : `🎮 ${PAD_NAMES[t]} ${key(t, 'cast')} ${key(t, 'pull')}`;
    return `<div class="slot" style="--pc:${c}"><div class="snum">J${i + 1}</div>
      <input class="sname" data-i="${i}" maxlength="14" value="${escapeHtml(s.name)}">
      <div class="sdev">${dev}</div><div class="smoney">💰 ${prof.money} · recorde ${prof.best ? fmtCm(prof.best) : '—'}</div>
      <div class="sleave">${key(game.devices.typeOf(s.src), 'cancel')} sair</div></div>`;
  }).join('');
  el.querySelectorAll('input.sname').forEach(inp => {
    inp.addEventListener('change', () => { const i = +inp.dataset.i; if (slots[i]) { slots[i].name = inp.value.trim() || `Jogador ${i + 1}`; saveNames(); renderLobby(); } });
  });
  const n = slots.filter(Boolean).length;
  $('startBtn').disabled = n === 0;
  $('startBtn').textContent = MOBILE ? '▶ Jogar' : n ? `Começar (${n} jogador${n > 1 ? 'es' : ''}) — START / ENTER` : 'Entre com pelo menos 1 jogador';
}
function saveNames() { localStorage.setItem('pdl-names', JSON.stringify(slots.map((s, i) => (s ? s.name : savedNames[i] || '')))); }
function escapeHtml(s) { return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

function lobbyUpdate() {
  const d = game.devices;
  for (const p of d.joinPresses()) {
    const idx = slots.findIndex(s => s && srcEq(s.src, p));
    if (idx >= 0) {
      // já está dentro: Enter/Start inicia
      const isStart = p.kind === 'kb' ? (d.hit.has('Enter') || d.hit.has('NumpadEnter')) : d.pads[p.index].hit[9];
      if (isStart) startGame();
      continue;
    }
    if (p.kind === 'kb' && d.mouseLHit) continue; // clique não entra sozinho
    const free = slots.findIndex(s => !s);
    if (free < 0) continue;
    slots[free] = { src: p, name: savedNames[free] || `Jogador ${free + 1}` };
    game.sfx.init(); game.sfx.coin();
    renderLobby();
  }
  // sair do lobby
  slots.forEach((s, i) => {
    if (!s) return;
    const leave = s.src.kind === 'kb' ? d.hit.has('KeyQ') : d.pads[s.src.index] && d.pads[s.src.index].hit[1];
    if (leave) { slots[i] = null; renderLobby(); }
  });
}

$('startBtn').addEventListener('click', () => {
  if (!slots.some(Boolean)) { slots[0] = { src: { kind: MOBILE ? 'touch' : 'kb' }, name: savedNames[0] || 'Jogador 1' }; }
  if (MOBILE) { // tela cheia e paisagem, quando o navegador permitir
    const el = document.documentElement;
    Promise.resolve(el.requestFullscreen?.({ navigationUI: 'hide' })).then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
  }
  startGame();
});
$('kbJoin').addEventListener('click', () => {
  if (slots.some(s => s && s.src.kind === 'kb')) return;
  const free = slots.findIndex(s => !s); if (free < 0) return;
  slots[free] = { src: { kind: 'kb' }, name: savedNames[free] || `Jogador ${free + 1}` };
  game.sfx.init(); renderLobby();
});

function startGame() {
  if (!slots.some(Boolean)) return;
  saveNames();
  game.sfx.init();
  slots.forEach((s, i) => { if (s) game.anglers.push(new Angler(game, game.anglers.length, s.src, s.name)); });
  $('lobby').classList.add('hidden');
  game.state = 'play';
  game.devices.pointerLockWanted = game.anglers.some(a => a.src.kind === 'kb');
  game.devices.setTouchVisible(game.anglers.some(a => a.src.kind === 'touch'));
  document.body.classList.add('playing');
  layout();
  renderRankingMini();
  game.anglers.forEach(a => a.msg('Boa pescaria!', 2.5, 'good'));
}

function backToLobby() {
  game.anglers.forEach(a => a.dispose());
  game.anglers = [];
  closeOverlay();
  game.state = 'lobby';
  game.devices.pointerLockWanted = false;
  game.devices.setTouchVisible(false);
  document.body.classList.remove('playing');
  if (document.pointerLockElement) document.exitPointerLock();
  $('lobby').classList.remove('hidden');
  renderLobby(); renderRankingTitle();
  layout();
}

// ------------------------------------------------------------ Overlays globais
function openOverlay(name) {
  game.overlay = name;
  $('pause').classList.toggle('hidden', name !== 'pause');
  $('book').classList.toggle('hidden', name !== 'book');
  if (name === 'book') renderBook();
  if (name === 'pause') renderPause();
}
function closeOverlay() { game.overlay = null; $('pause').classList.add('hidden'); $('book').classList.add('hidden'); }

function renderPause() {
  $('sfxBtn').textContent = `Efeitos: ${game.sfx.sfxOn ? 'ligados' : 'desligados'}`;
  $('musicBtn').textContent = `Música: ${game.sfx.musicOn ? 'ligada' : 'desligada'}`;
}
$('resumeBtn').addEventListener('click', closeOverlay);
$('bookBtn').addEventListener('click', () => openOverlay('book'));
$('menuBtn').addEventListener('click', backToLobby);
$('sfxBtn').addEventListener('click', () => { game.sfx.toggleSfx(); renderPause(); });
$('musicBtn').addEventListener('click', () => { game.sfx.toggleMusic(); renderPause(); });
$('bookClose').addEventListener('click', closeOverlay);

function rankingHtml(n = 10) {
  const r = game.records.data.ranking.slice(0, n);
  if (!r.length) return '<div class="empty">Ninguém pescou nada ainda. Seja o primeiro!</div>';
  return '<ol class="rank">' + r.map((e, i) => `<li class="${i === 0 ? 'top' : ''}"><span class="rpos">${i + 1}º</span><span class="rname">${escapeHtml(e.name)}</span><span class="rfish">${e.species}</span><span class="rcm">${fmtCm(e.cm)}</span><span class="rkg">${fmtWeight(e.kg)}</span></li>`).join('') + '</ol>';
}
function renderBook() {
  const d = game.records.data;
  $('bookSpecies').innerHTML = SPECIES.map(sp => {
    const s = d.species[sp.id];
    if (!s) return `<div class="card unknown"><div class="cn">???</div><div class="cd">${sp.legendary ? 'Uma lenda vive nas profundezas...' : 'Ainda não pescado.'}</div></div>`;
    return `<div class="card"><div class="cn">${sp.name}</div><div class="cr">Recorde: <b>${fmtCm(s.best)}</b> · ${fmtWeight(s.bestKg)}</div><div class="cr">por ${escapeHtml(s.holder || '—')} · capturas: ${s.count}</div><div class="cr">🎣 Gosta de: <b>${sp.likes}</b> · isca ${sp.pref.sink > sp.pref.surface ? 'afundante' : 'de superfície'}</div><div class="cd">${sp.desc}</div></div>`;
  }).join('');
  $('bookRanking').innerHTML = rankingHtml(15);
  $('bookTotal').textContent = `Total de peixes pescados no lago: ${d.total}`;
}
function renderRankingTitle() { $('titleRanking').innerHTML = rankingHtml(5); }
function renderRankingMini() {
  const el = $('rankMini');
  const ps = game.anglers.filter(a => a.sessionBest).sort((a, b) => b.sessionBest.lenCm - a.sessionBest.lenCm);
  const lake = game.records.data.ranking[0];
  let html = lake ? `<div class="rl">🏆 Recorde: ${escapeHtml(lake.name)} — ${lake.species} ${fmtCm(lake.cm)}</div>` : '';
  if (game.anglers.length > 1 && ps.length) html += ps.map((a, i) => `<div style="color:${a.color.css}">${i + 1}º ${escapeHtml(a.name)}: ${fmtCm(a.sessionBest.lenCm)}</div>`).join('');
  el.innerHTML = html;
  el.classList.toggle('hidden', !html || game.state !== 'play');
}

let toastT = 0;
function toast(t) { $('toast').textContent = t; $('toast').classList.add('show'); toastT = 2.5; }
game.devices.onPadChange = (gp, on) => {
  toast(on ? `🎮 Controle conectado: ${gp.id.split('(')[0].trim()}` : '🎮 Controle desconectado');
  if (game.state === 'lobby') renderLobby();
};

// ------------------------------------------------------------ Layout tela dividida
let viewports = [];
function layout() {
  const W = innerWidth, H = innerHeight;
  renderer.setSize(W, H);
  const n = game.anglers.length;
  let rects;
  if (n <= 1) rects = [[0, 0, W, H]];
  else if (n === 2) rects = [[0, 0, W / 2, H], [W / 2, 0, W / 2, H]];
  else rects = [[0, 0, W / 2, H / 2], [W / 2, 0, W / 2, H / 2], [0, H / 2, W / 2, H / 2], [W / 2, H / 2, W / 2, H / 2]];
  viewports = rects.map(r => r.map(Math.floor));
  game.anglers.forEach((a, i) => {
    const [x, y, w, h] = viewports[i];
    a.camera.aspect = w / h; a.camera.updateProjectionMatrix();
    Object.assign(a.hud.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
    a.hud.classList.toggle('compact', n > 1);
  });
  const extra = n === 3 ? viewports[3] : null;
  overviewCam.aspect = extra ? extra[2] / extra[3] : W / H; overviewCam.updateProjectionMatrix();
  $('overviewLabel').classList.toggle('hidden', !extra);
  if (extra) Object.assign($('overviewLabel').style, { left: extra[0] + 'px', top: extra[1] + 'px', width: extra[2] + 'px' });
  document.body.classList.toggle('split', n > 1);
}
addEventListener('resize', layout);

function pauseIfNeeded() { if (game.state === 'play' && !game.overlay) openOverlay('pause'); }
addEventListener('blur', pauseIfNeeded);
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement) pauseIfNeeded(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseIfNeeded(); });

// ------------------------------------------------------------ Loop
const clock = new THREE.Clock();
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, clock.getDelta());
  const d = game.devices;
  d.poll();

  if (game.state === 'lobby') {
    lobbyUpdate();
    game.time += dt;
    simulate(dt);
  } else {
    const states = game.anglers.map(a => d.read(a.src));
    const free = i => game.anglers[i].mode !== 'shop';
    const anyPause = states.some((s, i) => s.pause && (game.overlay || free(i)));
    const anyBook = states.some((s, i) => s.book && (game.overlay || free(i)));
    if (game.overlay) {
      if (game.overlay === 'pause') {
        if (anyPause || states.some(s => s.confirm)) closeOverlay();
        else if (anyBook) openOverlay('book');
        else if (states.some(s => s.swap)) backToLobby();
        else if (states.some(s => s.music)) { game.sfx.toggleMusic(); renderPause(); }
      } else if (game.overlay === 'book') {
        if (anyBook || anyPause || states.some(s => s.confirm || s.back)) closeOverlay();
      }
    } else {
      if (anyPause) openOverlay('pause');
      else if (anyBook) openOverlay('book');
      else {
        game.time += dt;
        game.anglers.forEach((a, i) => a.update(dt, states[i]));
        simulate(dt);
      }
    }
  }
  toastT -= dt; if (toastT <= 0) $('toast').classList.remove('show');
  render();
  d.endFrame();
}

function simulate(dt) {
  for (const f of game.fishes) if (f.state !== 'hooked') f.update(dt, game.lures, fishCtx);
  for (let i = game.respawns.length - 1; i >= 0; i--) {
    const r = game.respawns[i]; r.t -= dt;
    if (r.t <= 0) { spawnFish(r.legendary ? SPECIES.find(s => s.legendary) : pickSpecies()); game.respawns.splice(i, 1); }
  }
  game.fx.update(dt);
  world.update(dt);
}

function render() {
  renderer.shadowMap.needsUpdate = true;
  const W = innerWidth, H = innerHeight;
  const orbit = () => {
    const a = game.time * 0.05;
    overviewCam.position.set(Math.cos(a) * 62, 24, Math.sin(a) * 52);
    overviewCam.lookAt(0, -2, 0);
  };
  if (game.state === 'lobby' || !game.anglers.length) {
    renderer.setViewport(0, 0, W, H); renderer.setScissor(0, 0, W, H);
    overviewCam.aspect = W / H; overviewCam.updateProjectionMatrix();
    orbit();
    renderer.render(scene, overviewCam);
    return;
  }
  game.anglers.forEach((a, i) => {
    const [x, y, w, h] = viewports[i];
    const gy = H - y - h; // WebGL conta de baixo para cima
    renderer.setViewport(x, gy, w, h); renderer.setScissor(x, gy, w, h);
    renderer.render(scene, a.camera);
    renderer.shadowMap.needsUpdate = false;
  });
  if (game.anglers.length === 3) {
    const [x, y, w, h] = viewports[3];
    renderer.setViewport(x, H - y - h, w, h); renderer.setScissor(x, H - y - h, w, h);
    orbit();
    renderer.render(scene, overviewCam);
  }
}

window.pescaria = game; // útil para depuração no console
renderLobby();
renderRankingTitle();
layout();
frame();
