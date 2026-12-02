// Vegetación instanciada: cada árbol toma el color de la imagen original en su posición.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';
import { world } from './world.js';

const TYPES = ['SNOWPINE', 'PINE', 'JUNGLE', 'PALM', 'OAK', 'CHERRY', 'ACACIA', 'POPLAR', 'DEAD', 'CACTUS', 'BUSH', 'SWAMPTREE', 'ROCK'];

// ---------- utilidades de geometría low-poly
const M = new THREE.Matrix4();
function part(geo, color, tint, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1 } = {}) {
  let g = geo.index ? geo.toNonIndexed() : geo.clone();
  g.deleteAttribute('uv');
  M.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
  g.applyMatrix4(M);
  g.computeVertexNormals();
  const n = g.attributes.position.count;
  const c = new THREE.Color(color);
  const col = new Float32Array(n * 3), tt = new Float32Array(n);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; tt[i] = tint; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aTint', new THREE.BufferAttribute(tt, 1));
  return g;
}
// Deforma ligeramente los vértices para un aspecto más orgánico
function jitter(geo, amt, seed = 1) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  const p = g.attributes.position;
  const key = (x, y, z) => `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`;
  const off = new Map();
  let s = seed;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647 - 0.5; };
  for (let i = 0; i < p.count; i++) {
    const k = key(p.getX(i), p.getY(i), p.getZ(i));
    if (!off.has(k)) off.set(k, [rnd() * amt, rnd() * amt, rnd() * amt]);
    const o = off.get(k);
    p.setXYZ(i, p.getX(i) + o[0], p.getY(i) + o[1], p.getZ(i) + o[2]);
  }
  return g;
}
const TRUNK = 0x6b4a2f, DARKTRUNK = 0x3d2a1c, WHITE = 0xffffff;

function buildType(name, lod = 0) {
  const parts = [];
  const ico = (r, d = 0) => new THREE.IcosahedronGeometry(r, lod ? 0 : d);
  const segs = lod ? 5 : 7;
  switch (name) {
    case 'PINE':
    case 'SNOWPINE': {
      const snow = name === 'SNOWPINE';
      parts.push(part(new THREE.CylinderGeometry(0.45, 0.7, 4, 5), TRUNK, 0, { y: 2 }));
      const tiers = [[4.6, 6.5, 4.5], [3.7, 5.5, 8.0], [2.6, 4.8, 11.2], [1.5, 3.6, 14.0]];
      const leaf = snow ? 0xc8dccf : 0xffffff;
      tiers.forEach(([r, h, y], i) => {
        if (lod && i === 3) return;
        parts.push(part(jitter(new THREE.ConeGeometry(r, h, segs), 0.25, 3 + i), leaf, 1, { y, ry: i * 0.7 }));
        if (snow) parts.push(part(new THREE.ConeGeometry(r * 0.72, h * 0.42, segs), 0xf4f8fb, 0, { y: y + h * 0.3, ry: i * 0.7 }));
      });
      break;
    }
    case 'JUNGLE': {
      parts.push(part(new THREE.CylinderGeometry(0.5, 0.9, 8, 5), TRUNK, 0, { y: 4, rz: 0.05 }));
      parts.push(part(jitter(ico(4.6, 1), 0.7, 5), WHITE, 1, { y: 10, sy: 0.62 }));
      parts.push(part(jitter(ico(3.4, 1), 0.6, 6), 0xe8f0e0, 1, { x: 2.6, y: 8.8, z: 1.2, sy: 0.65 }));
      parts.push(part(jitter(ico(3.2, 1), 0.6, 7), 0xf0f0e8, 1, { x: -2.4, y: 9.2, z: -1.6, sy: 0.65 }));
      parts.push(part(jitter(ico(2.8, 1), 0.5, 8), 0xffffff, 1, { x: 0.4, y: 12.4, z: -0.4, sy: 0.7 }));
      break;
    }
    case 'PALM': {
      // tronco curvado en segmentos
      let x = 0, y = 0;
      for (let i = 0; i < 5; i++) {
        const lean = 0.12 + i * 0.05;
        parts.push(part(new THREE.CylinderGeometry(0.42 - i * 0.04, 0.5 - i * 0.04, 2.8, 5), 0x8a6a45, 0, { x: x + Math.sin(lean) * 1.4, y: y + 1.4, rz: -lean }));
        x += Math.sin(lean) * 2.8; y += Math.cos(lean) * 2.75;
      }
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + 0.3;
        const leaf = new THREE.PlaneGeometry(1.7, 6.4, 1, lod ? 2 : 4);
        leaf.translate(0, 3.2, 0);
        const pp = leaf.attributes.position;
        for (let k = 0; k < pp.count; k++) { const ly = pp.getY(k); pp.setZ(k, 0.07 * ly * ly); }
        leaf.rotateX(1.0);
        leaf.rotateY(a);
        leaf.translate(x, y + 0.2, 0);
        parts.push(part(leaf, 0xd8f0c0, 1));
      }
      parts.push(part(ico(0.8, 0), 0x6a5030, 0, { x, y: y - 0.2 }));
      break;
    }
    case 'OAK': {
      parts.push(part(new THREE.CylinderGeometry(0.55, 0.95, 5, 6), TRUNK, 0, { y: 2.5 }));
      parts.push(part(jitter(ico(4.4, 1), 0.7, 11), WHITE, 1, { y: 8 }));
      parts.push(part(jitter(ico(3.2, 1), 0.5, 12), 0xeef3e6, 1, { x: 2.8, y: 6.8, z: 0.8 }));
      parts.push(part(jitter(ico(3.0, 1), 0.5, 13), 0xf3f6ee, 1, { x: -2.6, y: 7.1, z: -1.2 }));
      parts.push(part(jitter(ico(2.8, 1), 0.5, 14), WHITE, 1, { x: 0.3, y: 10.6, z: 1.6 }));
      break;
    }
    case 'CHERRY': {
      parts.push(part(new THREE.CylinderGeometry(0.45, 0.8, 4.5, 6), 0x4e3328, 0, { y: 2.2, rz: 0.12 }));
      parts.push(part(new THREE.CylinderGeometry(0.25, 0.4, 3.5, 5), 0x4e3328, 0, { x: 1.2, y: 5.2, rz: -0.6 }));
      parts.push(part(jitter(ico(3.9, 1), 0.6, 21), WHITE, 1, { y: 7.2, sy: 0.85 }));
      parts.push(part(jitter(ico(3.0, 1), 0.5, 22), 0xfff0f4, 1, { x: 3.0, y: 6.4, z: 1.0, sy: 0.85 }));
      parts.push(part(jitter(ico(2.8, 1), 0.5, 23), 0xfff4f6, 1, { x: -2.6, y: 6.8, z: -1.0, sy: 0.85 }));
      parts.push(part(jitter(ico(2.4, 1), 0.4, 24), WHITE, 1, { x: 0.4, y: 9.6, z: -0.6 }));
      break;
    }
    case 'ACACIA': {
      parts.push(part(new THREE.CylinderGeometry(0.4, 0.7, 6, 5), 0x5a4030, 0, { y: 3, rz: 0.1 }));
      parts.push(part(new THREE.CylinderGeometry(0.25, 0.35, 3.5, 5), 0x5a4030, 0, { x: 1.4, y: 6.6, rz: -0.7 }));
      parts.push(part(new THREE.CylinderGeometry(0.25, 0.35, 3.5, 5), 0x5a4030, 0, { x: -1.3, y: 6.5, rz: 0.7 }));
      parts.push(part(jitter(new THREE.CylinderGeometry(5.6, 4.2, 1.8, 9), 0.5, 31), WHITE, 1, { y: 8.6 }));
      parts.push(part(jitter(new THREE.CylinderGeometry(3.4, 2.8, 1.4, 8), 0.4, 32), 0xf6f0e0, 1, { x: 1.2, y: 9.8, z: 0.6 }));
      break;
    }
    case 'POPLAR': {
      parts.push(part(new THREE.CylinderGeometry(0.3, 0.5, 5, 5), 0x5a4030, 0, { y: 2.5 }));
      parts.push(part(jitter(ico(1, 1), 0.08, 41), WHITE, 1, { y: 9.5, sx: 2.2, sy: 6.2, sz: 2.2 }));
      break;
    }
    case 'DEAD': {
      parts.push(part(new THREE.CylinderGeometry(0.35, 0.75, 7, 5), DARKTRUNK, 0.35, { y: 3.5, rz: 0.08 }));
      const br = [[0.9, 5.5, 0, -0.9], [-0.8, 6.2, 0.3, 0.8], [0.2, 7.2, -0.8, 0.2], [0.5, 4.2, 0.6, -1.2], [-0.4, 7.6, 0.2, 0.6]];
      br.forEach(([x, y, z, rz], i) => parts.push(part(new THREE.CylinderGeometry(0.12, 0.25, 3.6, 4), DARKTRUNK, 0.35, { x: x * 1.4, y, z, rz, ry: i })));
      break;
    }
    case 'CACTUS': {
      const G = 0x4f7a3a;
      parts.push(part(new THREE.CylinderGeometry(0.75, 0.85, 7, 7), G, 0, { y: 3.5 }));
      parts.push(part(new THREE.SphereGeometry(0.75, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2), G, 0, { y: 7 }));
      parts.push(part(new THREE.CylinderGeometry(0.45, 0.45, 1.8, 6), G, 0, { x: 1.3, y: 3.2, rz: Math.PI / 2 }));
      parts.push(part(new THREE.CylinderGeometry(0.45, 0.45, 2.6, 6), G, 0, { x: 2.0, y: 4.4 }));
      parts.push(part(new THREE.CylinderGeometry(0.4, 0.4, 1.4, 6), G, 0, { x: -1.1, y: 4.4, rz: Math.PI / 2 }));
      parts.push(part(new THREE.CylinderGeometry(0.4, 0.4, 2.0, 6), G, 0, { x: -1.6, y: 5.3 }));
      break;
    }
    case 'BUSH': {
      parts.push(part(jitter(ico(2.4, 1), 0.4, 51), WHITE, 1, { y: 1.6, sy: 0.75 }));
      parts.push(part(jitter(ico(1.7, 1), 0.3, 52), 0xf0f6e8, 1, { x: 1.8, y: 1.2, z: 0.6, sy: 0.75 }));
      parts.push(part(jitter(ico(1.5, 1), 0.3, 53), 0xf6f6ee, 1, { x: -1.5, y: 1.1, z: -0.8, sy: 0.75 }));
      break;
    }
    case 'SWAMPTREE': {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        parts.push(part(new THREE.CylinderGeometry(0.15, 0.3, 3.2, 4), 0x2e2a22, 0, { x: Math.cos(a) * 1.0, y: 1.2, z: Math.sin(a) * 1.0, rx: Math.sin(a) * 0.5, rz: -Math.cos(a) * 0.5 }));
      }
      parts.push(part(new THREE.CylinderGeometry(0.4, 0.6, 6, 5), 0x2e2a22, 0, { y: 5 }));
      parts.push(part(jitter(ico(4.0, 1), 0.7, 61), WHITE, 1, { y: 9.5, sy: 0.6 }));
      parts.push(part(jitter(ico(2.8, 1), 0.5, 62), 0xe0ece8, 1, { x: 2.4, y: 8.4, sy: 0.6 }));
      parts.push(part(jitter(ico(2.6, 1), 0.5, 63), 0xe8f0ec, 1, { x: -2.2, y: 8.8, z: 1.2, sy: 0.6 }));
      break;
    }
    case 'ROCK': {
      parts.push(part(jitter(new THREE.DodecahedronGeometry(2.6, 0), 1.0, 71), WHITE, 1, { y: 0.9, sy: 0.7 }));
      parts.push(part(jitter(new THREE.DodecahedronGeometry(1.5, 0), 0.6, 72), 0xf0f0f0, 1, { x: 2.2, y: 0.5, z: 0.9, sy: 0.7 }));
      break;
    }
  }
  return mergeGeometries(parts, false);
}

// Ajuste del color de la imagen: más brillo y algo de saturación (la imagen incluye sombras pintadas)
function tuneColor(r, g, b, type) {
  const c = new THREE.Color(r / 255, g / 255, b / 255);
  const hsl = {}; c.getHSL(hsl);
  let s = hsl.s, l = hsl.l;
  switch (type) {
    case 'SNOWPINE': s *= 0.6; l = Math.min(0.78, l * 1.1 + 0.05); break;
    case 'CHERRY': s = Math.min(1, s * 1.2); l = Math.min(0.66, l * 1.12 + 0.03); break;
    case 'ROCK': l = Math.min(0.7, l * 1.15); break;
    case 'DEAD': l *= 0.9; break;
    case 'PINE': s = Math.min(1, s * 1.15 + 0.02); l = Math.min(0.42, l * 0.84); break;
    default: s = Math.min(1, s * 1.1); l = Math.min(0.5, l * 0.98 + 0.01);
  }
  c.setHSL(hsl.h, s, l);
  return c;
}

const CHUNKS_X = 6, CHUNKS_Z = 5;
export function createVegetation(fraction = 1, lodDist = 420) {
  const buf = world.treesBuf;
  const dv = new DataView(buf);
  const n = buf.byteLength / 20;
  const cw = world.W / CHUNKS_X, cd = world.D / CHUNKS_Z;
  // byType[tipo][bloque] = lista de offsets
  const byType = TYPES.map(() => Array.from({ length: CHUNKS_X * CHUNKS_Z }, () => []));
  for (let i = 0; i < n; i++) {
    const o = i * 20;
    if (fraction < 1) {
      const hsh = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
      if (hsh > fraction) continue;
    }
    const x = dv.getFloat32(o, true), z = dv.getFloat32(o + 8, true);
    const cx = Math.min(CHUNKS_X - 1, Math.max(0, Math.floor((x + world.W / 2) / cw)));
    const cz = Math.min(CHUNKS_Z - 1, Math.max(0, Math.floor((z + world.D / 2) / cd)));
    byType[dv.getUint8(o + 12)][cz * CHUNKS_X + cx].push(o);
  }
  const uniforms = { uTime: { value: 0 } };
  const group = new THREE.Group();
  group.name = 'vegetation';
  const meshes = [];
  const geos = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const col = new THREE.Color();

  TYPES.forEach((name, ti) => {
    const chunks = byType[ti];
    if (!chunks.some((c) => c.length)) return;
    const geoHi = buildType(name, 0);
    const geoLo = buildType(name, 1);
    geos.push(geoHi, geoLo);
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: name === 'PALM' ? THREE.DoubleSide : THREE.FrontSide });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = uniforms.uTime;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aTint;\nuniform float uTime;')
        .replace('#include <color_vertex>', `
          vColor = vec3(1.0);
          #ifdef USE_COLOR
            vColor *= color;
          #endif
          #ifdef USE_INSTANCING_COLOR
            vColor *= mix(vec3(1.0), instanceColor.rgb, aTint);
          #endif`)
        .replace('#include <begin_vertex>', `
          vec3 transformed = vec3(position);
          #ifdef USE_INSTANCING
            float ph = instanceMatrix[3].x * 0.11 + instanceMatrix[3].z * 0.07;
            float sw = sin(uTime * 1.4 + ph) * 0.6 + sin(uTime * 2.3 + ph * 1.7) * 0.4;
            float hk = max(position.y - 2.0, 0.0);
            transformed.x += sw * 0.012 * hk * hk * 0.1;
            transformed.z += sw * 0.008 * hk * hk * 0.1;
          #endif`);
    };
    const dead = name === 'DEAD';
    chunks.forEach((list, ci) => {
      if (!list.length) return;
      const mesh = new THREE.InstancedMesh(geoHi, mat, list.length);
      list.forEach((o, i) => {
        p.set(dv.getFloat32(o, true), dv.getFloat32(o + 4, true) - 0.25, dv.getFloat32(o + 8, true));
        const sc = dv.getUint8(o + 16) / 50;
        const rot = (dv.getUint8(o + 17) / 255) * Math.PI * 2;
        q.setFromAxisAngle(up, rot);
        const vs = name === 'ROCK' ? sc * 1.2 : sc * (0.9 + ((i * 7) % 5) * 0.05);
        s.set(sc, vs, sc);
        m4.compose(p, q, s);
        mesh.setMatrixAt(i, m4);
        const c = tuneColor(dv.getUint8(o + 13), dv.getUint8(o + 14), dv.getUint8(o + 15), name);
        if (dead) c.lerp(new THREE.Color(0x4a3426), 0.5);
        mesh.setColorAt(i, col.copy(c));
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      mesh.computeBoundingBox();
      mesh.userData = { geoHi, geoLo };
      mesh.name = `veg_${name}_${ci}`;
      group.add(mesh);
      meshes.push(mesh);
    });
  });

  const box = new THREE.Box3();
  let frame = 0;
  return {
    group,
    update(t, camera) {
      uniforms.uTime.value = t;
      if (!camera || (frame++ % 10)) return;
      // LOD por bloque: geometría simplificada para los bloques lejanos
      for (const m of meshes) {
        box.copy(m.boundingBox);
        const d = box.distanceToPoint(camera.position);
        const g = d > lodDist ? m.userData.geoLo : m.userData.geoHi;
        if (m.geometry !== g) m.geometry = g;
      }
    },
    dispose() { geos.forEach((g) => g.dispose()); meshes.forEach((m) => { m.material.dispose(); m.dispose(); }); },
    count: meshes.reduce((a, m) => a + m.count, 0),
  };
}

export { buildType, part, jitter, tuneColor };
