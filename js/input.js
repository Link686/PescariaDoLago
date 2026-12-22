// Entrada: teclado+mouse e até 4 controles (Gamepad API, mapeamento "standard").
// Botões referenciados pela POSIÇÃO (padrão da Gamepad API):
//   0 = face de baixo, 1 = face da direita, 2 = face da esquerda, 3 = face de cima,
//   4/5 = ombros, 6/7 = gatilhos, 8 = select, 9 = start, 12-15 = direcional
const DZ = 0.2;
const dz = v => (Math.abs(v) < DZ ? 0 : (v - Math.sign(v) * DZ) / (1 - DZ));

export function padType(id = '') {
  const s = id.toLowerCase();
  if (/057e|nintendo|pro controller|joy-con|switch/.test(s)) return 'switch';
  if (/054c|playstation|dualsense|dualshock|wireless controller|ps4|ps5/.test(s)) return 'ps';
  return 'xbox';
}
export const PAD_NAMES = { switch: 'Nintendo Switch', ps: 'PlayStation', xbox: 'Xbox / genérico' };

export class Devices {
  constructor(canvas) {
    this.canvas = canvas;
    this.down = new Set(); this.hit = new Set();
    this.mouseL = false; this.mouseR = false; this.mouseLHit = false; this.mouseRHit = false;
    this.mouseDX = 0; this.mouseDY = 0; this.pointerLockWanted = false;
    this.pads = {}; // index -> estado
    this.onPadChange = null;
    const typing = () => document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName);
    window.addEventListener('keydown', e => {
      if (typing()) { if (e.code === 'Enter' || e.code === 'Escape') document.activeElement.blur(); return; }
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.hit.add(e.code);
      this.down.add(e.code);
    });
    window.addEventListener('keyup', e => this.down.delete(e.code));
    window.addEventListener('blur', () => { this.down.clear(); this.mouseL = this.mouseR = false; });
    canvas.addEventListener('mousedown', e => {
      if (this.pointerLockWanted && document.pointerLockElement !== canvas) { canvas.requestPointerLock?.(); return; }
      if (e.button === 0) { this.mouseL = true; this.mouseLHit = true; }
      if (e.button === 2) { this.mouseR = true; this.mouseRHit = true; }
    });
    window.addEventListener('mouseup', e => { if (e.button === 0) this.mouseL = false; if (e.button === 2) this.mouseR = false; });
    window.addEventListener('mousemove', e => {
      if (document.pointerLockElement === canvas) { this.mouseDX += e.movementX; this.mouseDY += e.movementY; }
    });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    window.addEventListener('gamepadconnected', e => this.onPadChange && this.onPadChange(e.gamepad, true));
    window.addEventListener('gamepaddisconnected', e => { delete this.pads[e.gamepad.index]; this.onPadChange && this.onPadChange(e.gamepad, false); });
    this.isTouch = matchMedia('(pointer: coarse)').matches && navigator.maxTouchPoints > 0;
    this.touch = { mx: 0, my: 0, camDX: 0, camDY: 0, down: new Set(), hit: new Set(), navLock: false };
    if (this.isTouch) this.buildTouch();
  }

  // Controles na tela (celular): analógico à esquerda, botões à direita, arrastar à direita gira a câmera
  buildTouch() {
    const T = this.touch;
    const cap = (el, e) => { try { el.setPointerCapture(e.pointerId); } catch (_) { /* toque já encerrado */ } };
    const root = document.createElement('div');
    root.id = 'touchUI'; root.className = 'hidden';
    root.innerHTML = `
      <div class="tzone tleft"></div><div class="tzone tright"></div>
      <div class="tstick"><div class="tknob"></div></div>
      <div class="tbtns">
        <button class="tb tb-a" data-act="a">🎣</button>
        <button class="tb tb-pull" data-act="pull">Fisgar</button>
        <button class="tb tb-run" data-act="run">Correr</button>
        <button class="tb tb-swap" data-act="swap">Isca</button>
        <button class="tb tb-cancel" data-act="cancel">✕</button>
      </div>
      <div class="ttop"><button class="tb tb-sm" data-act="book">📖</button><button class="tb tb-sm" data-act="pause">⏸</button></div>`;
    document.body.appendChild(root);
    this.touchRoot = root;
    const stick = root.querySelector('.tstick'), knob = root.querySelector('.tknob');
    const R = 56;
    let sId = null, ox = 0, oy = 0, cId = null, lx = 0, ly = 0;
    const left = root.querySelector('.tleft'), right = root.querySelector('.tright');
    const home = () => { stick.style.left = ''; stick.style.top = ''; stick.classList.remove('on'); knob.style.transform = ''; };
    left.addEventListener('pointerdown', e => {
      if (sId !== null) return; sId = e.pointerId; cap(left, e);
      ox = e.clientX; oy = e.clientY; stick.style.left = ox + 'px'; stick.style.top = oy + 'px'; stick.classList.add('on');
      T.mx = T.my = 0; e.preventDefault();
    });
    left.addEventListener('pointermove', e => {
      if (e.pointerId !== sId) return;
      let dx = e.clientX - ox, dy = e.clientY - oy; const m = Math.hypot(dx, dy);
      if (m > R) { dx *= R / m; dy *= R / m; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      T.mx = dz(dx / R); T.my = dz(-dy / R);
    });
    const endS = e => { if (e.pointerId !== sId) return; sId = null; T.mx = T.my = 0; home(); };
    left.addEventListener('pointerup', endS); left.addEventListener('pointercancel', endS);
    right.addEventListener('pointerdown', e => { if (cId !== null) return; cId = e.pointerId; cap(right, e); lx = e.clientX; ly = e.clientY; e.preventDefault(); });
    right.addEventListener('pointermove', e => { if (e.pointerId !== cId) return; T.camDX += e.clientX - lx; T.camDY += e.clientY - ly; lx = e.clientX; ly = e.clientY; });
    const endC = e => { if (e.pointerId === cId) cId = null; };
    right.addEventListener('pointerup', endC); right.addEventListener('pointercancel', endC);
    root.querySelectorAll('.tb').forEach(btn => {
      const act = btn.dataset.act; const ids = new Set();
      btn.addEventListener('pointerdown', e => { e.preventDefault(); cap(btn, e); ids.add(e.pointerId); T.down.add(act); T.hit.add(act); btn.classList.add('press'); navigator.vibrate?.(8); });
      const up = e => { ids.delete(e.pointerId); if (!ids.size) { T.down.delete(act); btn.classList.remove('press'); } };
      btn.addEventListener('pointerup', up); btn.addEventListener('pointercancel', up);
      btn.addEventListener('contextmenu', e => e.preventDefault());
    });
    root.addEventListener('contextmenu', e => e.preventDefault());
  }

  setTouchVisible(on) { if (this.touchRoot) this.touchRoot.classList.toggle('hidden', !on); if (!on) { this.touch.down.clear(); this.touch.mx = this.touch.my = 0; } }

  rawPads() { return navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(p => p && p.connected) : []; }

  poll() {
    for (const gp of this.rawPads()) {
      let s = this.pads[gp.index];
      if (!s) s = this.pads[gp.index] = { prev: [], down: [], hit: [], axes: [0, 0, 0, 0], prevLy: 0, flick: false, id: gp.id, type: padType(gp.id) };
      for (let i = 0; i < gp.buttons.length; i++) {
        const b = gp.buttons[i];
        const d = b.pressed || b.value > 0.5;
        s.hit[i] = d && !s.prev[i]; s.down[i] = d; s.prev[i] = d;
      }
      s.rt = gp.buttons[7] ? gp.buttons[7].value : 0;
      const lx = dz(gp.axes[0] || 0), ly = dz(gp.axes[1] || 0), rx = dz(gp.axes[2] || 0), ry = dz(gp.axes[3] || 0);
      s.flick = ly > 0.65 && s.prevLy <= 0.35; // puxar o analógico esquerdo para trás
      s.prevLy = ly;
      s.axes = [lx, ly, rx, ry];
    }
  }

  padName(i) { const p = this.rawPads().find(p => p.index === i); return p ? p.id : ''; }
  typeOf(src) { if (!src || src.kind === 'kb') return 'kb'; if (src.kind === 'touch') return 'touch'; const s = this.pads[src.index]; return s ? s.type : padType(this.padName(src.index)); }

  // Pressionamentos "entrar" no lobby
  joinPresses() {
    const out = [];
    if (this.hit.has('Enter') || this.hit.has('Space') || this.hit.has('NumpadEnter')) out.push({ kind: 'kb' });
    for (const i in this.pads) {
      const h = this.pads[i].hit;
      if (h[0] || h[1] || h[2] || h[3] || h[9]) out.push({ kind: 'pad', index: +i, start: !!h[9] || !!h[0] });
    }
    return out;
  }

  // Estado do frame para uma fonte
  read(src) {
    const st = { moveX: 0, moveY: 0, camX: 0, camY: 0, castHeld: false, castPressed: false, reel: 0, pull: false, cancel: false, swap: false,
      interact: false, run: false, pause: false, book: false, confirm: false, up: false, down: false, back: false, alt: false, music: false, manualCam: false };
    if (!src) return st;
    if (src.kind === 'kb') {
      const k = c => this.down.has(c), h = c => this.hit.has(c);
      st.moveX = (k('KeyD') ? 1 : 0) - (k('KeyA') ? 1 : 0);
      st.moveY = (k('KeyW') ? 1 : 0) - (k('KeyS') ? 1 : 0);
      st.camX = (k('ArrowRight') ? 1 : 0) - (k('ArrowLeft') ? 1 : 0) + this.mouseDX * 0.12;
      st.camY = (k('ArrowDown') ? 1 : 0) - (k('ArrowUp') ? 1 : 0) + this.mouseDY * 0.12;
      st.manualCam = st.camX !== 0 || st.camY !== 0;
      const shift = k('ShiftLeft') || k('ShiftRight');
      st.castHeld = k('Space') || this.mouseL;
      st.castPressed = h('Space') || this.mouseLHit;
      st.reel = st.castHeld ? (shift ? 0.4 : 1) : 0;
      st.pull = h('KeyF') || h('KeyS') || this.mouseRHit;
      st.cancel = h('KeyQ');
      st.swap = h('Tab');
      st.interact = h('KeyE');
      st.run = shift;
      st.pause = h('Escape') || h('KeyP');
      st.book = h('KeyR');
      st.confirm = h('Enter') || h('Space');
      st.alt = h('KeyF');
      st.up = h('KeyW') || h('ArrowUp');
      st.down = h('KeyS') || h('ArrowDown');
      st.back = h('Escape') || h('KeyQ') || h('KeyE');
      st.music = h('KeyM');
    } else if (src.kind === 'touch') {
      const T = this.touch, D = a => T.down.has(a), H = a => T.hit.has(a);
      st.moveX = T.mx; st.moveY = T.my;
      st.camX = T.camDX * 0.16; st.camY = T.camDY * 0.16;
      st.manualCam = st.camX !== 0 || st.camY !== 0;
      st.castHeld = D('a'); st.castPressed = H('a'); st.reel = D('a') ? 1 : 0;
      st.pull = H('pull'); st.alt = H('pull');
      st.cancel = H('cancel'); st.back = H('cancel');
      st.swap = H('swap'); st.interact = H('a'); st.confirm = H('a');
      st.run = D('run'); st.pause = H('pause'); st.book = H('book');
      st.up = T.my > 0.6 && !T.navLock; st.down = T.my < -0.6 && !T.navLock;
      if (Math.abs(T.my) > 0.6) T.navLock = true; else if (Math.abs(T.my) < 0.3) T.navLock = false;
    } else {
      const s = this.pads[src.index];
      if (!s) return st;
      const [lx, ly, rx, ry] = s.axes;
      const D = i => !!s.down[i], H = i => !!s.hit[i];
      st.moveX = Math.max(-1, Math.min(1, lx + (D(15) ? 1 : 0) - (D(14) ? 1 : 0)));
      st.moveY = Math.max(-1, Math.min(1, -ly + (D(12) ? 1 : 0) - (D(13) ? 1 : 0)));
      st.camX = rx; st.camY = ry;
      st.manualCam = rx !== 0 || ry !== 0;
      st.castHeld = D(0) || s.rt > 0.3;
      st.castPressed = H(0) || H(7);
      st.reel = Math.max(D(0) ? 1 : 0, s.rt > 0.05 ? s.rt : 0);
      st.pull = H(2) || H(5) || H(4) || s.flick;
      st.cancel = H(1);
      st.swap = H(3);
      st.interact = H(0);
      st.run = D(10) || D(1);
      st.pause = H(9);
      st.book = H(8);
      st.confirm = H(0);
      st.alt = H(2);
      st.up = H(12) || (ly < -0.6 && !s.navLock);
      st.down = H(13) || (ly > 0.6 && !s.navLock);
      if (Math.abs(ly) > 0.6) s.navLock = true; else if (Math.abs(ly) < 0.3) s.navLock = false;
      st.back = H(1);
    }
    return st;
  }

  rumble(src, weak, strong, ms) {
    if (!src || src.kind !== 'pad') return;
    const gp = this.rawPads().find(p => p.index === src.index);
    const act = gp && gp.vibrationActuator;
    if (act && act.playEffect) act.playEffect('dual-rumble', { startDelay: 0, duration: ms, weakMagnitude: Math.min(1, weak), strongMagnitude: Math.min(1, strong) }).catch(() => {});
  }

  endFrame() { this.touch.hit.clear(); this.touch.camDX = this.touch.camDY = 0; this.hit.clear(); this.mouseLHit = false; this.mouseRHit = false; this.mouseDX = 0; this.mouseDY = 0; }
}
