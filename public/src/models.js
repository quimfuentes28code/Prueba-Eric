// Primitivas low-poly y un "Builder" que fusiona piezas con colores por vértice en pocas mallas.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();

export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function prep(geo, color, o = {}) {
  let g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k);
  _e.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ');
  _q.setFromEuler(_e);
  _m.compose(_v.set(o.x || 0, o.y || 0, o.z || 0), _q, _s.set(o.sx ?? o.s ?? 1, o.sy ?? o.s ?? 1, o.sz ?? o.s ?? 1));
  g.applyMatrix4(_m);
  if (o.parent) g.applyMatrix4(o.parent);
  g.computeVertexNormals();
  const n = g.attributes.position.count;
  const c = color instanceof THREE.Color ? color : new THREE.Color(color);
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

// ---------- geometrías base (origen en la base)
export const G = {
  box: (w, h, d) => new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0),
  cyl: (rt, rb, h, seg = 8) => new THREE.CylinderGeometry(rt, rb, h, seg).translate(0, h / 2, 0),
  cone: (r, h, seg = 8) => new THREE.ConeGeometry(r, h, seg).translate(0, h / 2, 0),
  sphere: (r, ws = 8, hs = 6) => new THREE.SphereGeometry(r, ws, hs),
  ico: (r, d = 0) => new THREE.IcosahedronGeometry(r, d),
  dodeca: (r) => new THREE.DodecahedronGeometry(r, 0),
  // Pirámide de base cuadrada
  pyr: (w, h, d = w) => new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1).rotateY(Math.PI / 4).scale(w, h, d).translate(0, h / 2, 0),
  // Tejado a dos aguas: prisma triangular (ancho w en X, alto h, fondo d en Z)
  gable(w, h, d) {
    const s = new THREE.Shape();
    s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2);
  },
  torus: (r, t, rs = 8, ts = 24) => new THREE.TorusGeometry(r, t, rs, ts),
  // Medio cilindro (toldo de carreta) a lo largo de Z
  halfCyl: (r, len, seg = 8) => new THREE.CylinderGeometry(r, r, len, seg, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2),
};

export function jitterGeo(geo, amt, seed = 1) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  const p = g.attributes.position;
  const r = rng(seed);
  const map = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = `${p.getX(i).toFixed(2)},${p.getY(i).toFixed(2)},${p.getZ(i).toFixed(2)}`;
    if (!map.has(k)) map.set(k, [(r() - 0.5) * amt, (r() - 0.5) * amt, (r() - 0.5) * amt]);
    const o = map.get(k);
    p.setXYZ(i, p.getX(i) + o[0], p.getY(i) + o[1], p.getZ(i) + o[2]);
  }
  return g;
}

export class Builder {
  constructor() { this.solid = []; this.glowNight = []; this.glowAlways = []; this.trans = []; }
  add(geo, color, o) { this.solid.push(prep(geo, color, o)); return this; }
  window(geo, color, o) { this.glowNight.push(prep(geo, color, o)); return this; }
  glow(geo, color, o) { this.glowAlways.push(prep(geo, color, o)); return this; }
  build(mats) {
    const g = new THREE.Group();
    const mk = (list, mat, shadow) => {
      if (!list.length) return;
      const geo = mergeGeometries(list, false);
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = shadow; m.receiveShadow = shadow;
      g.add(m);
    };
    mk(this.solid, mats.solid, true);
    mk(this.glowNight, mats.night, false);
    mk(this.glowAlways, mats.always, false);
    return g;
  }
}

export function createMaterials() {
  return {
    solid: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.02, flatShading: true }),
    night: new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(0.35, 0.35, 0.35) }),
    always: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  };
}

// ---------- piezas compuestas (coordenadas locales; y = 0 es el suelo de la pieza)

// Casa con tejado a dos aguas. o: {x, y, z, ry, w, d, h, rh, wall, roof, door, chimney, snow}
export function house(b, o) {
  const { x = 0, y = 0, z = 0, ry = 0, w = 10, d = 8, h = 6, rh = 4.5, wall = 0xcbb89a, roof = 0x8a3b2a, snow = false } = o;
  const P = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(1, 1, 1));
  b.add(G.box(w, h, d), wall, { parent: P });
  // vigas oscuras en las esquinas (estilo entramado)
  const beam = new THREE.Color(wall).multiplyScalar(0.55);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.add(G.box(0.6, h, 0.6), beam, { x: sx * (w / 2 - 0.2), z: sz * (d / 2 - 0.2), parent: P });
  b.add(G.gable(w + 1.4, rh, d + 1.2), roof, { y: h, parent: P });
  if (snow) b.add(G.gable(w + 1.6, rh * 0.45, d + 1.4), 0xf3f6fa, { y: h + rh * 0.62, parent: P });
  b.add(G.box(1.6, 3, 0.3), 0x3a2618, { z: d / 2 + 0.1, parent: P });
  // ventanas (brillan de noche)
  b.window(G.box(1.2, 1.2, 0.2), 0xffc870, { x: -w / 4, y: h * 0.55, z: d / 2 + 0.12, parent: P });
  b.window(G.box(1.2, 1.2, 0.2), 0xffc870, { x: w / 4, y: h * 0.55, z: d / 2 + 0.12, parent: P });
  b.window(G.box(0.2, 1.2, 1.2), 0xffc870, { x: w / 2 + 0.12, y: h * 0.55, parent: P });
  if (o.chimney) b.add(G.box(1.3, rh + 2, 1.3), 0x6a5a50, { x: w / 4, y: h, z: -d / 5, parent: P });
}

// Casa de tejado plano (adobe / desierto)
export function flatHouse(b, o) {
  const { x = 0, y = 0, z = 0, ry = 0, w = 8, d = 8, h = 5, wall = 0xc89a6a, top = 0x9a5a3a } = o;
  const P = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(1, 1, 1));
  b.add(G.box(w, h, d), wall, { parent: P });
  b.add(G.box(w + 0.6, 0.7, d + 0.6), top, { y: h, parent: P });
  b.add(G.box(1.4, 2.6, 0.3), 0x3a2618, { z: d / 2 + 0.1, parent: P });
  b.window(G.box(1, 1, 0.2), 0xffc870, { x: w / 4, y: h * 0.6, z: d / 2 + 0.12, parent: P });
  if (o.awning) b.add(G.box(w * 0.7, 0.3, 3), o.awning, { y: h * 0.62, z: d / 2 + 1.5, rx: 0.25, parent: P });
}

// Torre redonda con tejado cónico o almenada
export function tower(b, o) {
  const { x = 0, y = 0, z = 0, r = 4, h = 20, wall = 0x8a8070, roof = 0x3a3a48, rh = 8, crenel = false, seg = 10 } = o;
  b.add(G.cyl(r, r * 1.08, h, seg), wall, { x, y, z });
  if (crenel) {
    b.add(G.cyl(r * 1.18, r * 1.18, 1.4, seg), wall, { x, y: y + h, z });
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      if (i % 2) b.add(G.box(1.4, 1.6, 1.4), wall, { x: x + Math.cos(a) * r * 1.08, y: y + h + 1.4, z: z + Math.sin(a) * r * 1.08, ry: -a });
    }
  } else {
    b.add(G.cone(r * 1.3, rh, seg), roof, { x, y: y + h, z });
  }
  b.window(G.box(0.9, 1.6, 0.2), 0xffb860, { x, y: y + h * 0.7, z: z + r + 0.05 });
}

// Muro recto con almenas entre dos puntos
export function wall(b, x1, z1, x2, z2, { y = 0, h = 10, t = 3, color = 0x7a7064, crenel = true } = {}) {
  const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz), a = Math.atan2(dx, dz);
  b.add(G.box(t, h, len), color, { x: (x1 + x2) / 2, y, z: (z1 + z2) / 2, ry: a });
  if (crenel) {
    const n = Math.floor(len / 2.6);
    for (let i = 0; i < n; i += 2) {
      const f = (i + 0.5) / n;
      b.add(G.box(t + 0.3, 1.4, 1.3), color, { x: x1 + dx * f, y: y + h, z: z1 + dz * f, ry: a });
    }
  }
}

// Empalizada de troncos siguiendo una polilínea; ground(x, z) devuelve la altura local
export function palisade(b, pts, ground, { h = 7, spacing = 1.6, color = 0x6a4a2c } = {}) {
  for (let k = 0; k < pts.length - 1; k++) {
    const [x1, z1] = pts[k], [x2, z2] = pts[k + 1];
    const len = Math.hypot(x2 - x1, z2 - z1);
    const n = Math.max(1, Math.round(len / spacing));
    for (let i = 0; i <= n; i++) {
      const x = x1 + (x2 - x1) * i / n, z = z1 + (z2 - z1) * i / n;
      const y = ground(x, z) - 0.5;
      const hh = h * (0.9 + ((i * 37) % 7) * 0.03);
      b.add(G.cyl(0.55, 0.6, hh, 5), color, { x, y, z });
      b.add(G.cone(0.6, 1.4, 5), color, { x, y: y + hh, z });
    }
    // travesaño
    const a = Math.atan2(x2 - x1, z2 - z1);
    const ym = (ground(x1, z1) + ground(x2, z2)) / 2;
    b.add(G.box(0.4, 0.5, len), new THREE.Color(color).multiplyScalar(0.8), { x: (x1 + x2) / 2, y: ym + h * 0.55, z: (z1 + z2) / 2, ry: a });
  }
}

// Valla baja de madera
export function fence(b, pts, ground, { h = 2.2, spacing = 3, color = 0x7a5a38 } = {}) {
  for (let k = 0; k < pts.length - 1; k++) {
    const [x1, z1] = pts[k], [x2, z2] = pts[k + 1];
    const len = Math.hypot(x2 - x1, z2 - z1);
    const n = Math.max(1, Math.round(len / spacing));
    for (let i = 0; i <= n; i++) {
      const x = x1 + (x2 - x1) * i / n, z = z1 + (z2 - z1) * i / n;
      b.add(G.box(0.4, h, 0.4), color, { x, y: ground(x, z), z });
    }
    const a = Math.atan2(x2 - x1, z2 - z1);
    const ym = (ground(x1, z1) + ground(x2, z2)) / 2;
    b.add(G.box(0.2, 0.3, len), color, { x: (x1 + x2) / 2, y: ym + h * 0.7, z: (z1 + z2) / 2, ry: a });
    b.add(G.box(0.2, 0.3, len), color, { x: (x1 + x2) / 2, y: ym + h * 0.35, z: (z1 + z2) / 2, ry: a });
  }
}

// Tienda cónica (tipi)
export function tent(b, { x = 0, y = 0, z = 0, r = 6, h = 12, color = 0x8a5a3a, poles = true }) {
  b.add(jitterGeo(G.cone(r, h, 9), 0.5, (x * 13 + z * 7) | 0), color, { x, y, z });
  if (poles) for (let i = 0; i < 4; i++) {
    const a = i * 1.57 + 0.4;
    b.add(G.cyl(0.15, 0.2, 3.5, 4), 0x3a2a1a, { x: x + Math.cos(a) * 0.5, y: y + h - 1.2, z: z + Math.sin(a) * 0.5, rx: Math.sin(a) * 0.35, rz: -Math.cos(a) * 0.35 });
  }
}

// Yurta / choza redonda
export function roundHut(b, { x = 0, y = 0, z = 0, r = 6, h = 4.5, rh = 6, wall = 0xd8cfb8, roof = 0xb83a2a, stripes = null }) {
  b.add(G.cyl(r, r, h, 12), wall, { x, y, z });
  b.add(G.cone(r * 1.25, rh, 12), roof, { x, y: y + h, z });
  if (stripes) for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    b.add(G.box(0.5, rh * 1.05, 0.3), stripes, { x: x + Math.cos(a) * r * 0.62, y: y + h + rh * 0.02, z: z + Math.sin(a) * r * 0.62, ry: -a + Math.PI / 2, rz: 0, rx: 0.0 });
  }
  b.add(G.box(1.8, 2.8, 0.4), 0x3a2618, { x, y, z: z + r });
  b.window(G.box(1, 1, 0.2), 0xffb860, { x: x + r * 0.7, y: y + h * 0.6, z: z + r * 0.72, ry: -0.8 });
}

// Barco de vela
export function ship(b, { x = 0, y = 0, z = 0, ry = 0, s = 1, hull = 0x5a3a24, sail = 0xf2ece0 }) {
  const P = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(s, s, s));
  const sh = new THREE.Shape();
  sh.moveTo(-2.4, -7); sh.lineTo(2.4, -7); sh.lineTo(2.6, 2); sh.quadraticCurveTo(2.2, 6.5, 0, 9.5); sh.quadraticCurveTo(-2.2, 6.5, -2.6, 2); sh.closePath();
  const hullG = new THREE.ExtrudeGeometry(sh, { depth: 2.8, bevelEnabled: true, bevelSize: 0.5, bevelThickness: 0.6, bevelSegments: 1 }).rotateX(Math.PI / 2).translate(0, 2.8, 0);
  b.add(hullG, hull, { y: -0.4, parent: P });
  b.add(G.box(4.6, 0.3, 13), new THREE.Color(hull).multiplyScalar(1.4), { y: 2.9, parent: P });
  b.add(G.box(3.6, 2, 3.5), new THREE.Color(hull).multiplyScalar(1.2), { y: 1.8, z: -5, parent: P });
  b.add(G.cyl(0.25, 0.3, 13, 5), 0x4a3020, { y: 1.8, parent: P });
  b.add(G.cyl(0.2, 0.25, 9, 5), 0x4a3020, { y: 1.8, z: 4, parent: P });
  b.add(G.box(7, 6, 0.25), sail, { y: 6.5, z: 0.4, parent: P });
  b.add(G.box(5, 3.2, 0.25), sail, { y: 12, z: 0.4, parent: P });
  b.add(G.box(4.6, 4.2, 0.25), sail, { y: 6, z: 4.4, parent: P });
}

// Carreta cubierta
export function wagon(b, { x = 0, y = 0, z = 0, ry = 0, s = 1, cover = 0xeee6d2, body = 0x7a5232 }) {
  const P = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(s, s, s));
  b.add(G.box(4.5, 1.8, 9), body, { y: 1.6, parent: P });
  b.add(G.halfCyl(2.4, 8.2), cover, { y: 3.4, parent: P });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.add(G.cyl(1.3, 1.3, 0.4, 10), 0x3a2a1a, { x: sx * 2.4, y: 1.3, z: sz * 3, rz: Math.PI / 2, parent: P });
  b.add(G.box(0.3, 0.3, 4), body, { y: 1.2, z: 6.2, parent: P });
}

// Animales
export function mammoth(b, { x = 0, y = 0, z = 0, ry = 0, s = 1, fur = 0x7a4a2a }) {
  const P = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(s, s, s));
  const dark = new THREE.Color(fur).multiplyScalar(0.7);
  b.add(jitterGeo(G.sphere(1, 10, 8), 0.08, 3), fur, { y: 8, sx: 5, sy: 4.6, sz: 7, parent: P });
  b.add(jitterGeo(G.sphere(1, 9, 7), 0.08, 4), fur, { y: 10.2, z: 6.8, sx: 3.4, sy: 3.8, sz: 3.4, parent: P });
  b.add(G.sphere(1.6, 7, 5), dark, { y: 13.2, z: 6.6, parent: P });
  for (const [lx, lz] of [[-2.6, 3.6], [2.6, 3.6], [-2.6, -3.8], [2.6, -3.8]]) b.add(G.cyl(1.2, 1.35, 5.2, 7), dark, { x: lx, z: lz, parent: P });
  // trompa curvada
  b.add(G.cyl(0.9, 1.1, 4, 6), dark, { y: 6.2, z: 9.4, rx: 0.25, parent: P });
  b.add(G.cyl(0.6, 0.9, 3, 6), dark, { y: 3.6, z: 10.4, rx: 0.6, parent: P });
  for (const sx of [-1, 1]) {
    b.add(G.cone(0.5, 6, 6), 0xf2ead8, { x: sx * 1.6, y: 7.2, z: 8.8, rx: 2.0, rz: sx * 0.2, parent: P });
  }
  b.add(G.cyl(0.25, 0.4, 3, 5), dark, { y: 7.6, z: -7, rx: -0.5, parent: P });
}

export function bigCat(b, { x = 0, y = 0, z = 0, ry = 0, s = 1, fur = 0xc9944e }) {
  const P = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(s, s, s));
  b.add(G.sphere(1, 8, 6), fur, { y: 3.6, sx: 1.8, sy: 1.6, sz: 3.6, parent: P });
  b.add(G.sphere(1.4, 8, 6), fur, { y: 4.6, z: 3.6, parent: P });
  for (const [lx, lz] of [[-1, 2.2], [1, 2.2], [-1, -2.2], [1, -2.2]]) b.add(G.cyl(0.45, 0.5, 3, 5), fur, { x: lx, z: lz, parent: P });
  b.add(G.cyl(0.2, 0.3, 3.4, 4), fur, { y: 3.8, z: -4.6, rx: -1.1, parent: P });
  for (const sx of [-1, 1]) b.add(G.cone(0.18, 1.4, 4), 0xffffff, { x: sx * 0.5, y: 3.2, z: 4.6, rx: Math.PI, parent: P });
}

export function sheep(b, { x = 0, y = 0, z = 0, ry = 0 }) {
  b.add(jitterGeo(G.ico(1, 1), 0.2, (x * 31) | 0), 0xf4f0e6, { x, y: y + 1.6, z, sx: 1.4, sy: 1.1, sz: 1.8, ry });
  b.add(G.sphere(0.6, 6, 5), 0x2a2420, { x: x + Math.sin(ry) * 1.8, y: y + 1.9, z: z + Math.cos(ry) * 1.8 });
}

export function palm(b, { x = 0, y = 0, z = 0, h = 12, leaf = 0x5a8a3a }) {
  let px = x, py = y;
  for (let i = 0; i < 4; i++) {
    b.add(G.cyl(0.35, 0.45, h / 4 + 0.2, 5), 0x8a6a45, { x: px, y: py, z, rz: -0.12 });
    px += Math.sin(0.12) * h / 4; py += h / 4;
  }
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    b.add(G.box(1.4, 0.2, 6), leaf, { x: px + Math.cos(a) * 2.6, y: py - 0.6, z: z + Math.sin(a) * 2.6, ry: -a + Math.PI / 2, rx: 0.45 });
  }
}

export function rocks(b, { x = 0, y = 0, z = 0, r = 4, color = 0x8a8478, n = 4, seed = 1 }) {
  const R = rng(seed);
  for (let i = 0; i < n; i++) {
    const a = R() * Math.PI * 2, d = R() * r * 0.6;
    b.add(jitterGeo(G.dodeca(r * (0.4 + R() * 0.5)), r * 0.25, seed + i), color, { x: x + Math.cos(a) * d, y: y + r * 0.2, z: z + Math.sin(a) * d, sy: 0.7 + R() * 0.5, ry: R() * 6 });
  }
}

export function campfire(b, { x = 0, y = 0, z = 0 }) {
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    b.add(G.dodeca(0.5), 0x6a6460, { x: x + Math.cos(a) * 1.4, y: y + 0.2, z: z + Math.sin(a) * 1.4 });
  }
  b.add(G.box(0.4, 0.4, 2.4), 0x4a3020, { x, y: y + 0.3, z, ry: 0.6 });
  b.add(G.box(0.4, 0.4, 2.4), 0x4a3020, { x, y: y + 0.3, z, ry: -0.6 });
  b.glow(G.cone(0.8, 2.2, 6), 0xff8a30, { x, y: y + 0.4, z });
  b.glow(G.cone(0.45, 1.5, 6), 0xffe080, { x, y: y + 0.5, z });
}
