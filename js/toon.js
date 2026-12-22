import * as THREE from 'three';

// Estilo "desenho": sombreamento em 3 tons + contorno preto (casca invertida).
const GRAD = (() => {
  const t = new THREE.DataTexture(new Uint8Array([95, 175, 255]), 3, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
  return t;
})();

// gradiente suave para modelos com textura que já tem sombra desenhada
export const GRAD_SOFT = (() => {
  const t = new THREE.DataTexture(new Uint8Array([165, 215, 255]), 3, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
  return t;
})();

const toonCache = new Map();
export function toon(color, opts = {}) {
  const k = color + JSON.stringify(opts);
  if (!opts.unique && toonCache.has(k)) return toonCache.get(k);
  const m = new THREE.MeshToonMaterial({ color, gradientMap: GRAD, ...opts.params });
  if (!opts.unique) toonCache.set(k, m);
  return m;
}
export function toonMap(map, color = 0xffffff, params = {}) {
  return new THREE.MeshToonMaterial({ color, map, gradientMap: GRAD, ...params });
}

const outlineCache = new Map();
export const INK = 0x1c1410;
export function outlineMat(w = 0.012) {
  if (outlineCache.has(w)) return outlineCache.get(w);
  const m = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
  m.onBeforeCompile = sh => {
    sh.uniforms.ow = { value: w };
    sh.vertexShader = 'uniform float ow;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed += normalize(normal) * ow;');
  };
  m.customProgramCacheKey = () => 'outline' + w;
  outlineCache.set(w, m);
  return m;
}

// Cria uma malha com contorno. o: {x,y,z, rx,ry,rz, sx,sy,sz, s, ow, shadow}
export function ink(parent, geo, mat, o = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(o.x || 0, o.y || 0, o.z || 0);
  m.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0);
  if (o.s) m.scale.setScalar(o.s);
  if (o.sx || o.sy || o.sz) m.scale.set(o.sx || 1, o.sy || 1, o.sz || 1);
  m.castShadow = o.shadow !== false;
  if (o.ow !== 0) {
    const ol = new THREE.Mesh(geo, outlineMat(o.ow || 0.012));
    ol.castShadow = false; ol.raycast = () => {};
    m.add(ol);
  }
  parent.add(m);
  return m;
}

export const G = {
  sphere: (r, w = 20, h = 14) => new THREE.SphereGeometry(r, w, h),
  capsule: (r, len, seg = 12) => new THREE.CapsuleGeometry(r, len, 4, seg),
  cyl: (rt, rb, h, seg = 12) => new THREE.CylinderGeometry(rt, rb, h, seg),
};
