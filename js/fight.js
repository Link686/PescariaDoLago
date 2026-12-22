import { waterDepth, pondN, DEEP_SPOT } from './world.js';
import { lerpAngle } from './fish.js';

// Luta contra o peixe fisgado.
// - Recolher enquanto o peixe corre para longe aumenta muito a tensão.
// - Sem recolher, a linha corre (o peixe ganha distância) e a linha pode acabar.
// - Linha frouxa por muito tempo: o anzol escapa.
// - Inclinar a vara para o lado OPOSTO ao da corrida do peixe reduz a tensão e cansa o peixe.
const isRunning = fi => (fi.phase === 'run' || fi.phase === 'jump') && fi.stamina > 0;

export class Fight {
  constructor(fish, anchor, L, rod, cb) {
    this.fish = fish; this.anchor = anchor; this.L = Math.max(L, 3); this.rod = rod; this.cb = cb;
    const sp = fish.sp;
    // quanto maior o peixe, mais forte, mais fôlego, mais rápido e mais brigas
    const B = fish.sizeF; this.big = B;
    this.pull = sp.strength * (0.4 + 0.9 * B);
    this.staminaMax = sp.stamina * (0.45 + 1.3 * B) * (1 + 1.2 * sp.strength);
    this.lineMax = 38 + (rod.cast || 0) * 1.5;
    this.stamina = this.staminaMax;
    this.tension = 20; this.hookHold = 1; this.breakT = 0;
    this.vx = 0; this.vz = 0;
    this.runX = 0; this.runZ = 1;
    // Ao ser fisgado o peixe dispara para um lado e se afasta bastante (como no clássico)
    this.side = Math.random() < 0.5 ? -1 : 1;
    this.phase = 'run'; this.phaseT = 3 + Math.random() * 1.5 + fish.sizeF * 1.5; this.firstRun = true;
    this.setRunDir('away');
    this.jumpT = 0; this.jumpDur = 1; this.jumpH = 1; this.surge = 0; this.wakeT = 0; this.thrashT = 0;
    this.lateral = 0; this.rodState = 0; this.time = 0; this.dragging = false; this.payout = 0; this.tired = false; this.slack = false; this.slackLen = 0;
    // Precisa vencer o peixe pelo menos 2 vezes (lendário: 3): quando cansa, ele volta a brigar no meio do caminho
    this.round = 1; this.roundsNeeded = (sp.legendary ? 3 : 2) + (B > 0.7 ? 1 : 0); this.boltAt = 0;
    fish.state = 'hooked';
  }

  // O peixe nada sempre em CÍRCULO em volta do pescador (tangente), abrindo o raio aos poucos.
  // mode: 'away' abre o raio mais rápido; 'side' quase só circula.
  setRunDir(mode = 'side') {
    // 'away' abre o círculo, 'in' fecha (vem na sua direção), 'side' quase só circula
    this.outK = mode === 'away' ? 0.4 + Math.random() * 0.2 : mode === 'in' ? -(0.35 + Math.random() * 0.2) : (Math.random() - 0.3) * 0.25;
  }
  updateRunDir() {
    const f = this.fish;
    let ox = f.pos.x - this.anchor.x, oz = f.pos.z - this.anchor.z;
    const d = Math.hypot(ox, oz) || 1; ox /= d; oz /= d;
    const rx = -oz, rz = ox; // tangente (direita do pescador)
    let x = rx * this.side + ox * this.outK, z = rz * this.side + oz * this.outK;
    const l = Math.hypot(x, z) || 1;
    this.runX = x / l; this.runZ = z / l;
  }

  nextPhase(exhausted) {
    const sp = this.fish.sp, f = this.fish;
    const sizeK = 0.8 + f.sizeF * 0.6;
    const prev = this.phase;
    this.firstRun = false;
    if (exhausted || this.tired) {
      if (prev !== 'run' && Math.random() < 0.25) { this.phase = 'run'; this.phaseT = 1 + Math.random(); this.side = -this.side; this.setRunDir('side'); }
      else { this.phase = 'rest'; this.phaseT = 1.2 + Math.random() * 1.5; }
      return;
    }
    if (prev === 'run') {
      // depois de correr: respira um pouco ou se debate no lugar
      if (Math.random() < sp.jump * 0.25 && waterDepth(f.pos.x, f.pos.z) > 0.8) {
        this.phase = 'jump'; this.jumpT = 0;
        this.jumpDur = 0.8 + f.vis * 0.4; this.jumpH = 0.5 + f.vis * 0.7; this.phaseT = this.jumpDur;
        this.cb.onJump(f, true);
      } else if (Math.random() < 0.45) { this.phase = 'shake'; this.phaseT = 0.8 + Math.random() * 0.6; }
      else { this.phase = 'rest'; this.phaseT = (0.8 + Math.random() * 0.9) / sizeK; }
      return;
    }
    // nova corrida: geralmente troca de lado
    const flip = !this.keepSide && Math.random() < 0.7;
    this.keepSide = false;
    if (flip) this.side = -this.side;
    const r = Math.random();
    this.setRunDir(r < 0.28 ? 'away' : r < 0.45 ? 'in' : 'side');
    // ao trocar de direção o peixe pode pular para fora da água
    if (flip && Math.random() < (0.25 + sp.jump * 0.55) * (0.7 + 0.6 * this.big) && waterDepth(f.pos.x, f.pos.z) > 0.8) {
      this.phase = 'jump'; this.jumpT = 0; this.keepSide = true;
      this.jumpDur = 0.75 + f.vis * 0.35; this.jumpH = 0.6 + f.vis * 0.8; this.phaseT = this.jumpDur;
      this.cb.onJump(f, true);
      return;
    }
    this.phase = 'run';
    this.phaseT = (2.2 + Math.random() * 2.3) * sizeK;
    // Arrancada súbita: quem estiver recolhendo forte nessa hora sofre um pico de tensão
    this.surge = this.pull * (25 + 30 * f.sizeF) * (0.5 + 0.5 * Math.max(0, this.stamina / this.staminaMax));
  }

  // inp: { reel: 0..1, rodX: -1..1 }   retorna null | 'caught' | 'snap' | 'escaped' | 'lineout'
  update(dt, inp) {
    this.time += dt;
    const f = this.fish, sp = f.sp, P = this.anchor, rod = this.rod;
    const stamFrac = Math.max(0, this.stamina / this.staminaMax);
    const exhausted = this.stamina <= 0;
    this.phaseT -= dt;
    if (this.phaseT <= 0) { if (this.phase === 'jump') this.cb.onJump(f, false); this.nextPhase(exhausted); }

    const maxSpd = sp.speed * (0.75 + 0.75 * f.sizeF);
    const vig = exhausted ? 0.3 : 0.45 + 0.55 * stamFrac;
    let dvx = 0, dvz = 0;
    this.updateRunDir();
    if (this.phase === 'run' || this.phase === 'jump') {
      const spd = maxSpd * vig * (this.phase === 'jump' ? 0.6 : 1) * (this.firstRun ? 1.25 : 1);
      const wob = 0, c = 1, s = 0;
      dvx = (this.runX * c - this.runZ * s) * spd; dvz = (this.runX * s + this.runZ * c) * spd;
    } else if (this.phase === 'rest') { dvx = this.runX * 0.25; dvz = this.runZ * 0.25; }
    const kk = Math.min(1, dt * 3);
    this.vx += (dvx - this.vx) * kk; this.vz += (dvz - this.vz) * kk;

    // Limites do lago: o peixe só nada para onde há água
    const nx = f.pos.x + this.vx * dt, nz = f.pos.z + this.vz * dt;
    if (waterDepth(nx, nz) < 0.5 || pondN(nx, nz) > 0.95) {
      // bateu na margem: vira e corre para o outro lado
      // bateu na margem: inverte o sentido do círculo e fecha um pouco o raio
      this.side = -this.side; this.outK = -0.15;
      this.updateRunDir();
      if (this.phase === 'run' && Math.random() < 0.3 + sp.jump * 0.4 && waterDepth(f.pos.x, f.pos.z) > 0.8 && !this.tired) {
        this.phase = 'jump'; this.jumpT = 0; this.keepSide = true;
        this.jumpDur = 0.75 + f.vis * 0.35; this.jumpH = 0.6 + f.vis * 0.8; this.phaseT = this.jumpDur;
        this.cb.onJump(f, true);
      }
      const sp2 = Math.hypot(this.vx, this.vz) * 0.5;
      this.vx = this.runX * sp2; this.vz = this.runZ * sp2;
    } else { f.pos.x = nx; f.pos.z = nz; }

    let dx = f.pos.x - P.x, dz = f.pos.z - P.z;
    let dist = Math.hypot(dx, dz) || 0.001;
    const ox = dx / dist, oz = dz / dist;
    const vmag = Math.hypot(this.vx, this.vz);
    const outward = Math.min(1, Math.max(0, this.vx * ox + this.vz * oz) / Math.max(0.5, maxSpd));
    const rx = -oz, rz = ox; // direita do pescador
    this.lateral = vmag > 0.3 ? (this.vx * rx + this.vz * rz) / vmag : 0;

    const reel = inp.reel, rodX = inp.rodX;
    const tired = this.tired;
    // Vara: inclinar CONTRA a corrida do peixe (seguir a seta) segura e cansa o peixe.
    // A favor da corrida: a tensão dispara. Parado no meio: tensão média.
    // Analógico: empurre PARA ONDE O PEIXE ESTÁ INDO (na visão da câmera, em 2D)
    const cy = inp.camYaw ?? Math.atan2(ox, oz);
    const fxc = Math.sin(cy), fzc = Math.cos(cy), rxc = -fzc, rzc = fxc;
    if (vmag > 0.3) {
      const nx2 = this.vx * rxc + this.vz * rzc, ny2 = this.vx * fxc + this.vz * fzc, nl = Math.hypot(nx2, ny2) || 1;
      this.needX = nx2 / nl; this.needY = ny2 / nl;
    } else { this.needX = 0; this.needY = 0; }
    const sx = inp.rodX || 0, sy = inp.rodY || 0, sl = Math.hypot(sx, sy);
    let rodMul = 1, drain = 1; this.rodState = 0;
    if (vmag > 0.3 && (this.phase === 'run' || this.phase === 'shake' || this.phase === 'rest')) {
      const dot = sl > 0.35 ? (sx * this.needX + sy * this.needY) / sl : 0;
      if (dot > 0.55 + 0.27 * this.big) { rodMul = 0.55 + 0.25 * this.big; drain = 2.6 - 0.8 * this.big; this.rodState = 1; }
      else if (dot < -0.2) { rodMul = 1.9; drain = 0.4; this.rodState = -1; }
      else if (isRunning(this)) { rodMul = dot > 0.3 ? 1.1 : 1.35; drain = dot > 0.3 ? 1.2 : 0.7; }
    }
    // parado: com o peixe correndo e o analógico solto, ou peixe cansado e sem recolher
    const idleNow = (vmag > 0.3 && this.phase !== 'jump' && sl <= 0.35 && reel < 0.02) || (this.tired && reel < 0.02);
    this.idleT = idleNow ? (this.idleT || 0) + dt : 0;
    this.idle = this.idleT > 1.2;
    const slackLen = this.L - dist;
    const pullDir = Math.min(1, outward + 0.5 * Math.abs(this.lateral) * Math.min(1, vmag / Math.max(0.5, maxSpd)));
    const running = (this.phase === 'run' || this.phase === 'jump') && !exhausted;
    let target;
    if (running) target = (18 + 55 * this.pull * vig * pullDir) * (0.85 + 0.4 * this.big);
    else if (this.phase === 'shake') target = 16 + Math.abs(Math.sin(this.time * 17)) * 28 * this.pull;
    else target = 10;
    target *= rodMul;
    if (this.rodState === -1) target += 12;
    if (this.phase === 'jump') target += sl > 0.35 ? 65 : 0; // no salto: solte o analógico
    const fishT = target;
    // Recolher com o peixe ainda forte é arriscado; cansado, ele vem sem muita briga
    if (reel > 0.02 && slackLen < 1) target += tired ? 10 * reel : (20 + 85 * this.pull * vig) * reel * (running ? 1.5 : 1);
    if (slackLen > 1) target = 3;
    target /= rod.strength; // vara melhor = linha mais resistente
    const rate = target > this.tension ? 3.2 : 6;
    this.tension += (target - this.tension) * (1 - Math.exp(-dt * rate));
    if (this.surge > 0) {
      const k = Math.min(1, dt * 6);
      if (reel > 0.02 && !tired) this.tension += this.surge * reel * k / rod.strength;
      this.surge -= this.surge * k;
      if (this.surge < 0.5) this.surge = 0;
    }

    // Linha: o carretel solta linha sozinho quando o peixe puxa; recolher só traz o peixe
    if (reel > 0.02) {
      let eff = 4.2 * reel * rod.reel * (tired ? 1 : Math.max(0.1, 1 - 0.8 * this.pull * vig));
      if (running && !tired) eff *= Math.max(0.1, 1 - pullDir);
      if (slackLen > 0.7) eff = 7 * reel * rod.reel;
      this.L = Math.max(0.5, this.L - eff * dt);
    }
    this.dragging = false; this.payout = 0;
    if (dist > this.L) {
      if (reel > 0.02 && (tired || !running)) { const k = this.L / dist; f.pos.x = P.x + dx * k; f.pos.z = P.z + dz * k; this.dragging = true; dist = this.L; }
      else { this.payout = dist - this.L; this.L = dist; }
    }
    this.slackLen = this.L - dist;

    // Fôlego
    const rawT = Math.min(this.tension * rod.strength, fishT);
    if (!exhausted) this.stamina -= dt * (0.35 + rawT / 45) * drain * (running ? 1.2 : 0.9);
    // Cansado e sem recolher: recupera aos poucos e volta a brigar
    if (tired && reel < 0.02) this.stamina = Math.min(this.staminaMax, this.stamina + dt * this.staminaMax * 0.035 * (0.8 + 0.6 * this.big));
    this.stamina = Math.max(-0.5, this.stamina);
    const sf = this.stamina / this.staminaMax;
    if (!this.tired && sf <= 0.3) {
      this.tired = true; this.phase = 'rest'; this.phaseT = 2;
      this.boltAt = this.round < this.roundsNeeded ? Math.max(7, dist * (0.5 + Math.random() * 0.2)) : 0;
      this.cb.onTired && this.cb.onTired(f);
    }
    else if (this.tired && this.boltAt && dist <= this.boltAt) {
      // segunda briga: recupera parte do fôlego e dispara de novo
      this.round++; this.boltAt = 0; this.tired = false;
      this.stamina = this.staminaMax * (0.75 - 0.15 * (this.round - 2));
      this.phase = 'run'; this.phaseT = (2.5 + Math.random()) * (0.8 + f.sizeF * 0.6);
      this.side = Math.random() < 0.5 ? -1 : 1; this.setRunDir('away');
      this.surge = this.pull * 35; this.boltGrace = 0.9 - 0.4 * this.big;
      this.cb.onBolt && this.cb.onBolt(f, true);
    }
    else if (this.tired && sf > 0.45) { this.tired = false; this.boltGrace = 0.9 - 0.4 * this.big; this.phase = 'run'; this.phaseT = 2; this.side = -this.side; this.setRunDir('side'); this.cb.onBolt && this.cb.onBolt(f); }

    // Profundidade / salto
    if (this.phase === 'jump') {
      this.jumpT += dt;
      const s = Math.min(1, this.jumpT / this.jumpDur);
      f.pos.y = -0.2 + this.jumpH * Math.sin(Math.PI * s);
      f.pitch = (s - 0.5) * 1.6;
    } else {
      const wd = waterDepth(f.pos.x, f.pos.z);
      // na luta o peixe fica perto da superfície, se debatendo (visível)
      const want = Math.max(0.2, Math.min(wd - 0.2, this.phase === 'rest' ? 0.7 : 0.3));
      f.pos.y += (-Math.max(0.05, want) - f.pos.y) * Math.min(1, dt * 1.2);
      f.pitch *= 0.9;
    }
    if (this.dragging && vmag < maxSpd * 0.6) f.heading = lerpAngle(f.heading, Math.atan2(-ox, -oz), dt * 4);
    else if (vmag > 0.2) f.heading = lerpAngle(f.heading, Math.atan2(this.vx, this.vz), dt * 5);
    if (this.phase === 'shake') f.heading += Math.sin(this.time * 20) * 0.08;
    else if (this.phase === 'run') f.heading += Math.sin(this.time * 13) * 0.05; // se debatendo enquanto corre
    // Rastro na água e respingos
    this.wakeT -= dt; this.thrashT -= dt;
    if (f.pos.y > -1 && this.phase !== 'jump' && (this.phase === 'run' || this.phase === 'shake') && this.wakeT <= 0) {
      this.wakeT = this.phase === 'run' ? 0.08 : 0.15; this.cb.onWake && this.cb.onWake(f, this.phase === 'run' ? 1 : 0.6);
    }
    if ((this.phase === 'run' || this.phase === 'shake') && this.thrashT <= 0 && !exhausted) {
      this.thrashT = this.phase === 'shake' ? 0.22 : 0.45 + Math.random() * 0.4;
      this.cb.onThrash && this.cb.onThrash(f, this.phase === 'shake' ? 0.5 : 0.35);
    }
    f.speed = this.phase === 'shake' ? 3 : vmag + (this.dragging ? 0.5 : 0);
    f.render(dt);

    // Condições de fim
    if (this.time < 1.2 + this.big * 1.0) this.tension = Math.min(this.tension, 88); // momento da fisgada (tempo de reagir)
    // tempo de reação quando ele volta a brigar (pare de recolher!)
    if (this.boltGrace > 0) { this.boltGrace -= dt; this.tension = Math.min(this.tension, 90); this.breakT = 0; }
    if (this.tension >= 100) { this.breakT += dt; if (this.breakT > 0.25) return 'snap'; }
    else this.breakT = Math.max(0, this.breakT - dt * 2);
    this.tension = Math.min(this.tension, 105);
    // Anzol: linha frouxa (peixe vindo na sua direção, sem recolher) ou forçar no salto fazem o peixe escapar
    this.slack = this.slackLen > 1.5;
    if (this.slack) this.hookHold -= dt * rod.hold * (0.22 + sp.wariness * 0.1) * (0.8 + 0.5 * this.big);
    else if (this.phase === 'jump' && this.tension > 48) this.hookHold -= dt * rod.hold * (this.tension - 48) / 30;
    // jogador parado (sem seguir o peixe nem recolher): o peixe se solta do anzol
    else if (this.idle) this.hookHold -= dt * rod.hold * (0.09 + sp.wariness * 0.05) * (0.8 + 0.5 * this.big);
    else this.hookHold = Math.min(1, this.hookHold + dt * 0.4);
    if (this.hookHold <= 0) return 'escaped';
    if (this.L > this.lineMax) return 'lineout';
    // Perto da margem: só sai da água se estiver cansado; senão dispara de novo
    if (dist < 6 && (!this.tired || this.round < this.roundsNeeded) && this.phase !== 'run' && this.phase !== 'jump') {
      if (this.tired) { this.round++; this.tired = false; this.stamina = this.staminaMax * 0.6; this.boltAt = 0; this.boltGrace = 0.9 - 0.4 * this.big; }
      this.phase = 'run'; this.phaseT = 1.5 + Math.random() * 1.5;
      this.side = Math.random() < 0.5 ? -1 : 1; this.setRunDir('away');
      if (this.cb.onBolt) this.cb.onBolt(f);
    }
    if (dist < 3.2 && this.tired && this.round >= this.roundsNeeded) return 'caught';
    return null;
  }
}
