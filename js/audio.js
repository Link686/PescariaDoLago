// Sons sintetizados com WebAudio (sem arquivos externos) + música ambiente generativa.
export class Sfx {
  constructor() {
    this.ctx = null;
    this.sfxOn = localStorage.getItem('pdl-sfx') !== '0';
    this.musicOn = localStorage.getItem('pdl-music') !== '0';
  }

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = this.ctx = new AC();
    this.out = c.createGain(); this.out.gain.value = 0.6; this.out.connect(c.destination);
    this.sfxBus = c.createGain(); this.sfxBus.gain.value = this.sfxOn ? 1 : 0; this.sfxBus.connect(this.out);
    this.musicBus = c.createGain(); this.musicBus.gain.value = this.musicOn ? 0.5 : 0; this.musicBus.connect(this.out);
    const n = c.sampleRate * 2;
    this.nbuf = c.createBuffer(1, n, c.sampleRate);
    const d = this.nbuf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    this.startAmbient();
    this.startMusic();
  }

  toggleSfx() { this.sfxOn = !this.sfxOn; localStorage.setItem('pdl-sfx', this.sfxOn ? '1' : '0'); if (this.sfxBus) this.sfxBus.gain.value = this.sfxOn ? 1 : 0; return this.sfxOn; }
  toggleMusic() { this.musicOn = !this.musicOn; localStorage.setItem('pdl-music', this.musicOn ? '1' : '0'); if (this.musicBus) this.musicBus.gain.value = this.musicOn ? 0.5 : 0; return this.musicOn; }

  noise({ dur = 0.3, type = 'bandpass', f = 1000, f2 = null, q = 1, g = 0.3, a = 0.005, delay = 0, bus = null }) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime + delay;
    const s = c.createBufferSource(); s.buffer = this.nbuf; s.loop = true;
    const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t);
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
    fl.Q.value = q;
    const gn = c.createGain();
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.exponentialRampToValueAtTime(g, t + a);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl); fl.connect(gn); gn.connect(bus || this.sfxBus);
    s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
  }

  tone({ type = 'sine', f = 440, f2 = null, dur = 0.2, g = 0.2, a = 0.005, delay = 0, bus = null }) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const gn = c.createGain();
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.exponentialRampToValueAtTime(g, t + a);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(gn); gn.connect(bus || this.sfxBus);
    o.start(t); o.stop(t + dur + 0.05);
  }

  splash(size = 1) {
    this.noise({ dur: 0.35 + size * 0.3, f: 1400, f2: 300, q: 0.8, g: Math.min(0.5, 0.18 + size * 0.2) });
    this.noise({ dur: 0.15, type: 'highpass', f: 3000, g: 0.08 * size });
  }
  plop() { this.tone({ f: 520, f2: 180, dur: 0.09, g: 0.18 }); this.noise({ dur: 0.08, f: 900, q: 2, g: 0.05 }); }
  twitch() { this.noise({ dur: 0.12, f: 700, f2: 1600, q: 2, g: 0.12 }); }
  tick() { this.noise({ dur: 0.025, type: 'highpass', f: 4000, g: 0.1, a: 0.001 }); }
  drag() { this.noise({ dur: 0.035, type: 'bandpass', f: 2600, q: 4, g: 0.14, a: 0.001 }); }
  whoosh() { this.noise({ dur: 0.4, f: 400, f2: 2200, q: 1.5, g: 0.22, a: 0.05 }); }
  bite() { this.tone({ type: 'triangle', f: 180, f2: 70, dur: 0.3, g: 0.45 }); this.splash(0.7); }
  hookset() { this.tone({ type: 'square', f: 330, dur: 0.08, g: 0.12 }); this.tone({ type: 'square', f: 494, dur: 0.14, g: 0.12, delay: 0.08 }); }
  snap() { this.tone({ type: 'sawtooth', f: 1800, f2: 200, dur: 0.18, g: 0.25 }); this.noise({ dur: 0.12, type: 'highpass', f: 2000, g: 0.3 }); }
  fail() { [392, 330, 262].forEach((f, i) => this.tone({ type: 'triangle', f, dur: 0.22, g: 0.18, delay: i * 0.15 })); }
  coin() { this.tone({ type: 'square', f: 988, dur: 0.07, g: 0.08 }); this.tone({ type: 'square', f: 1319, dur: 0.18, g: 0.08, delay: 0.07 }); }
  menu() { this.tone({ type: 'triangle', f: 660, dur: 0.05, g: 0.08 }); }
  deny() { this.tone({ type: 'square', f: 160, dur: 0.15, g: 0.1 }); }
  fanfare(big) {
    const notes = big ? [523, 659, 784, 1047, 784, 1047, 1319] : [523, 659, 784, 1047];
    notes.forEach((f, i) => {
      this.tone({ type: 'square', f, dur: 0.18, g: 0.09, delay: i * 0.11 });
      this.tone({ type: 'triangle', f: f / 2, dur: 0.22, g: 0.12, delay: i * 0.11 });
    });
  }

  startAmbient() {
    const c = this.ctx;
    const s = c.createBufferSource(); s.buffer = this.nbuf; s.loop = true;
    const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 380;
    const g = c.createGain(); g.gain.value = 0.05;
    const lfo = c.createOscillator(); lfo.frequency.value = 0.15;
    const lg = c.createGain(); lg.gain.value = 0.02; lfo.connect(lg); lg.connect(g.gain); lfo.start();
    s.connect(fl); fl.connect(g); g.connect(this.sfxBus); s.start();
    const chirp = () => {
      const base = 2200 + Math.random() * 1800, n = 2 + Math.floor(Math.random() * 4);
      for (let i = 0; i < n; i++) this.tone({ f: base, f2: base * (1.15 + Math.random() * 0.4), dur: 0.08, g: 0.025, delay: i * 0.12 });
      setTimeout(chirp, 3000 + Math.random() * 7000);
    };
    setTimeout(chirp, 2000);
  }

  // Música tranquila: progressão em loop com arpejo pentatônico
  startMusic() {
    const bpm = 84, beat = 60 / bpm;
    const chords = [[220, 277.2, 329.6], [196, 246.9, 293.7], [174.6, 220, 261.6], [196, 246.9, 329.6]];
    const scale = [440, 493.9, 554.4, 659.3, 740, 880];
    let bar = 0;
    const playBar = () => {
      if (!this.ctx) return;
      const ch = chords[bar % chords.length];
      this.tone({ type: 'triangle', f: ch[0] / 2, dur: beat * 3.8, g: 0.12, a: 0.08, bus: this.musicBus });
      ch.forEach(f => this.tone({ type: 'sine', f, dur: beat * 3.6, g: 0.035, a: 0.4, bus: this.musicBus }));
      for (let i = 0; i < 8; i++) {
        if (Math.random() < 0.45) continue;
        const f = scale[Math.floor(Math.random() * scale.length)];
        this.tone({ type: 'triangle', f, dur: beat * 0.9, g: 0.05, a: 0.01, delay: i * beat * 0.5, bus: this.musicBus });
      }
      bar++;
      setTimeout(playBar, beat * 4 * 1000);
    };
    playBar();
  }
}
