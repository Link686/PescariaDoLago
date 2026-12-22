import * as THREE from 'three';

// Ondulações e respingos na água (pool de objetos reutilizáveis).
export class Effects {
  constructor(scene) {
    this.rings = [];
    const rg = new THREE.RingGeometry(0.85, 1, 36); rg.rotateX(-Math.PI / 2);
    for (let i = 0; i < 140; i++) {
      const m = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
      m.visible = false; m.renderOrder = 3; scene.add(m);
      this.rings.push({ m, t: 0, life: 1, size: 1, active: false });
    }
    this.drops = [];
    const dg = new THREE.SphereGeometry(0.04, 6, 4);
    const dm = new THREE.MeshBasicMaterial({ color: 0xe6f6ff, transparent: true, opacity: 0.85 });
    for (let i = 0; i < 160; i++) {
      const m = new THREE.Mesh(dg, dm); m.visible = false; scene.add(m);
      this.drops.push({ m, v: new THREE.Vector3(), active: false });
    }
  }
  ripple(x, z, size = 1, life = 1.4) {
    const r = this.rings.find(r => !r.active) || this.rings.reduce((a, b) => (a.t / a.life > b.t / b.life ? a : b));
    r.active = true; r.t = 0; r.life = life; r.size = size;
    r.m.position.set(x, 0.03, z); r.m.visible = true;
  }
  splash(x, z, size = 1) {
    this.ripple(x, z, size * 0.6, 1.2);
    this.ripple(x, z, size * 1.2, 1.8);
    const n = Math.round(8 + size * 14), ss = Math.sqrt(size);
    for (let i = 0; i < n; i++) {
      const d = this.drops.find(d => !d.active); if (!d) break;
      d.active = true;
      d.m.position.set(x + (Math.random() - 0.5) * 0.3 * size, 0.05, z + (Math.random() - 0.5) * 0.3 * size);
      const a = Math.random() * Math.PI * 2, s = (0.5 + Math.random()) * 1.4 * ss;
      d.v.set(Math.cos(a) * s, 2 + Math.random() * 2.5 * ss, Math.sin(a) * s);
      d.m.scale.setScalar(0.6 + Math.random() * size * 0.8);
      d.m.visible = true;
    }
  }
  update(dt) {
    for (const r of this.rings) {
      if (!r.active) continue;
      r.t += dt; const k = r.t / r.life;
      if (k >= 1) { r.active = false; r.m.visible = false; continue; }
      r.m.scale.setScalar(r.size * (0.2 + k * 1.8));
      r.m.material.opacity = 0.55 * (1 - k);
    }
    for (const d of this.drops) {
      if (!d.active) continue;
      d.v.y -= 9.8 * dt;
      d.m.position.addScaledVector(d.v, dt);
      if (d.m.position.y < 0 && d.v.y < 0) { d.active = false; d.m.visible = false; }
    }
  }
}
