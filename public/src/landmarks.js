// Monumentos y asentamientos, colocados en las coordenadas exactas de la imagen original.
import * as THREE from 'three';
import { world, heightAt } from './world.js';
import {
  Builder, G, createMaterials, rng, jitterGeo, house, flatHouse, tower, wall, palisade, fence, tent,
  roundHut, ship, wagon, mammoth, bigCat, sheep, palm, rocks, campfire,
} from './models.js';

const UP = new THREE.Vector3(0, 1, 0);

export function createLandmarks() {
  const group = new THREE.Group();
  group.name = 'landmarks';
  const mats = createMaterials();
  const animated = [];
  const byId = Object.fromEntries(world.meta.landmarks.map((l) => [l.id, l]));

  const W2 = world.W / 2, D2 = world.D / 2;

  // Contexto de un monumento: conversión de px de imagen a coordenadas locales y altura del suelo
  function ctx(lm, baseOverride) {
    const base = baseOverride ?? lm.h;
    return {
      lm, base,
      L: (px, py) => [px - W2 - lm.x, py - D2 - lm.z],
      gr: (lx, lz) => heightAt(lm.x + lx, lm.z + lz) - base,
      place(obj) { obj.position.set(lm.x, base, lm.z); group.add(obj); return obj; },
    };
  }
  const build = (b, c) => c.place(b.build(mats));

  // =========================================================== NORTE
  { // Campamento de tiendas sobre el lago helado
    const c = ctx(byId.iglu); const b = new Builder();
    const tents = [[620, 192, 7, 14], [638, 189, 7.5, 15], [663, 188, 7, 12], [615, 216, 9, 16], [640, 221, 8, 14], [660, 207, 7, 12], [668, 223, 7.5, 13], [616, 233, 7, 12]];
    tents.forEach(([px, py, r, h]) => { const [x, z] = c.L(px, py); tent(b, { x, y: c.gr(x, z), z, r, h, color: 0x8c5e3c }); });
    const [fx, fz] = c.L(642, 206); campfire(b, { x: fx, y: c.gr(fx, fz), z: fz });
    build(b, c);
  }
  { // Cueva de hielo
    const c = ctx(byId.cueva, byId.cueva.groundH); const b = new Builder();
    const R = rng(5);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 1.7 + 0.6, d = 14 + R() * 10;
      const x = Math.cos(a) * d, z = Math.sin(a) * d * 0.7;
      b.add(jitterGeo(G.dodeca(7 + R() * 6), 3, 40 + i), i % 3 ? 0x9aa6b4 : 0xc8d2dc, { x, y: c.gr(x, z) + 2, z, sy: 0.8 + R() * 0.6, ry: R() * 6 });
    }
    b.add(jitterGeo(G.dodeca(15), 4, 9), 0xb4c0cc, { x: 0, y: c.gr(0, -4) + 8, z: -4, sx: 1.4, sy: 0.9 });
    b.add(G.sphere(6, 10, 6), 0x0d1218, { x: -6, y: c.gr(-6, 8) + 2, z: 8, sx: 1.3, sy: 0.9, sz: 0.5 });
    build(b, c);
  }
  { // Aldea del leñador
    const c = ctx(byId.aldea_nieve); const b = new Builder();
    [[1065, 225, 0.2], [1086, 214, -0.1], [1111, 214, 0.15], [1132, 229, -0.3], [1140, 247, 0.4], [1065, 254, -0.2]].forEach(([px, py, ry], i) => {
      const [x, z] = c.L(px, py);
      house(b, { x, y: c.gr(x, z), z, ry, w: 11, d: 8, h: 5, rh: 4.5, wall: 0x7a5232, roof: 0xe8eef4, snow: true, chimney: i % 2 === 0 });
    });
    const [fx, fz] = c.L(1098, 244); campfire(b, { x: fx, y: c.gr(fx, fz), z: fz });
    for (let i = 0; i < 5; i++) b.add(G.cyl(0.6, 0.6, 6, 6), 0x8a6040, { x: fx + 8, y: c.gr(fx + 8, fz) + 0.6 + (i % 2) * 1.1, z: fz - 4 + i * 1.3 - (i % 2) * 0.6, rz: Math.PI / 2 });
    build(b, c);
  }
  { // Fortaleza oscura
    const c = ctx(byId.castillo); const b = new Builder();
    const ST = 0x6e655a, DK = 0x4a433c, RF = 0x34302c;
    const P = (px, py) => c.L(px, py);
    // muralla exterior entre bastiones
    const bast = [P(1546, 206), P(1572, 140), P(1652, 145), P(1672, 200), P(1606, 236)];
    for (let i = 0; i < bast.length; i++) {
      const [x1, z1] = bast[i], [x2, z2] = bast[(i + 1) % bast.length];
      wall(b, x1, z1, x2, z2, { y: -2, h: 18, t: 4, color: ST });
    }
    // bastiones redondos de techo plano
    bast.forEach(([x, z], i) => tower(b, { x, y: -2, z, r: i === 4 ? 13 : 11, h: 26, wall: ST, crenel: true, seg: 12 }));
    // torre del homenaje escalonada
    const [kx, kz] = P(1608, 172);
    b.add(G.box(56, 30, 46), ST, { x: kx, y: -2, z: kz });
    b.add(G.box(42, 16, 34), DK, { x: kx, y: 28, z: kz - 4 });
    wall(b, kx - 28, kz + 23, kx + 28, kz + 23, { y: 28, h: 2, t: 1.5, color: ST });
    b.add(G.box(26, 14, 22), ST, { x: kx, y: 44, z: kz - 8 });
    // agujas
    [[1588, 98, 5, 40], [1608, 86, 6, 52], [1628, 94, 5, 42], [1596, 120, 4, 30], [1624, 122, 4, 30]].forEach(([px, py, r, h]) => {
      const [x, z] = P(px, py);
      tower(b, { x, y: 40, z, r, h, wall: ST, roof: RF, rh: r * 3.2, seg: 8 });
    });
    // puerta
    const [gx, gz] = P(1572, 222);
    b.add(G.box(10, 14, 3), 0x14100e, { x: gx, y: -1, z: gz, ry: 0.6 });
    // ventanas
    for (let i = 0; i < 10; i++) b.window(G.box(1.4, 2.6, 0.3), 0xffa040, { x: kx - 22 + i * 4.8, y: 14 + (i % 3) * 6, z: kz + 23.2 });
    build(b, c);
  }
  { // Recinto de los mamuts
    const lm = byId.mamuts; const c = ctx(lm, 0); const b = new Builder();
    const P = (px, py) => c.L(px, py);
    palisade(b, [P(1340, 382), P(1476, 312)], c.gr, { h: 8 });
    palisade(b, [P(1340, 382), P(1344, 478), P(1400, 511), P(1546, 513)], c.gr, { h: 8 });
    [[1410, 350], [1360, 415], [1390, 462]].forEach(([px, py]) => {
      const [x, z] = P(px, py); const y = c.gr(x, z);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.add(G.cyl(0.5, 0.6, 18, 5), 0x5a3e26, { x: x + sx * 3, y, z: z + sz * 3 });
      b.add(G.box(9, 1, 9), 0x6a4a2c, { x, y: y + 14, z });
      b.add(G.box(9, 3, 0.5), 0x6a4a2c, { x, y: y + 15, z: z + 4.3 });
      b.add(G.pyr(11, 8), 0x4a3422, { x, y: y + 18, z });
      b.add(G.cyl(0.15, 0.15, 5, 4), 0x2a2018, { x, y: y + 25, z });
    });
    [[1482, 392, 2.4], [1490, 452, 2.2]].forEach(([px, py, ry]) => { const [x, z] = P(px, py); mammoth(b, { x, y: c.gr(x, z), z, ry, s: 1.45 }); });
    [[1482, 341, 1.9], [1536, 353, 1.4]].forEach(([px, py, ry]) => { const [x, z] = P(px, py); bigCat(b, { x, y: c.gr(x, z), z, ry, s: 1.7 }); });
    build(b, c);
  }
  { // Aldea de los pinos (casas nevadas)
    const c = ctx(byId.aldea_pinos); const b = new Builder();
    [[1075, 466], [1096, 459], [1126, 460], [1149, 478], [1064, 491], [1090, 496], [1127, 506], [1161, 500], [1075, 521], [1101, 536], [1131, 526], [1165, 521]].forEach(([px, py], i) => {
      const [x, z] = c.L(px, py);
      house(b, { x, y: c.gr(x, z), z, ry: (i % 3 - 1) * 0.25, w: 12, d: 9, h: 6, rh: 5, wall: 0xb8b2a8, roof: 0xe9eef3, snow: true, chimney: true });
    });
    const [wx, wz] = c.L(1112, 492);
    b.add(G.cyl(2.2, 2.4, 2, 10), 0x7a7470, { x: wx, y: 0, z: wz });
    b.add(G.cone(3.2, 2.5, 4), 0x6a4a2c, { x: wx, y: 4, z: wz });
    b.add(G.box(0.3, 4, 0.3), 0x6a4a2c, { x: wx - 2, y: 0, z: wz }); b.add(G.box(0.3, 4, 0.3), 0x6a4a2c, { x: wx + 2, y: 0, z: wz });
    build(b, c);
  }

  // =========================================================== OESTE / VOLCANES
  { // Base tecnológica
    const c = ctx(byId.base); const b = new Builder();
    const P = (px, py) => c.L(px, py);
    // plataforma metálica
    const plat = [[600, 364], [806, 364], [806, 500], [766, 500], [754, 448], [690, 438], [640, 430], [600, 424]];
    const shape = new THREE.Shape(plat.map(([px, py]) => { const [x, z] = P(px, py); return new THREE.Vector2(x, -z); }));
    b.add(new THREE.ExtrudeGeometry(shape, { depth: 1.2, bevelEnabled: false }).rotateX(-Math.PI / 2), 0x5c6266, { y: -0.4 });
    // edificio de control con pantallas
    let [x, z] = P(636, 386);
    b.add(G.box(62, 12, 22), 0xd6dadc, { x, y: 0, z });
    b.add(G.box(64, 1.2, 24), 0x8a9094, { x, y: 12, z });
    for (let i = 0; i < 5; i++) b.glow(G.box(7, 4, 0.3), i % 2 ? 0x52e0ff : 0x7af0c8, { x: x - 24 + i * 9, y: 4, z: z + 11.2 });
    b.add(G.cyl(5, 5, 2, 16), 0x2a3036, { x: x + 14, y: 12.4, z: z - 1 });
    b.add(G.box(9, 0.5, 1), 0x9aa4aa, { x: x + 14, y: 14.6, z: z - 1, ry: 0.5 });
    b.add(G.box(9, 0.5, 1), 0x9aa4aa, { x: x + 14, y: 14.6, z: z - 1, ry: -1.07 });
    // torre oscura
    [x, z] = P(698, 420);
    b.add(G.box(28, 44, 30), 0x2e3c40, { x, y: 0, z });
    b.add(G.box(22, 8, 24), 0x3e5054, { x, y: 44, z });
    b.add(G.box(30, 3, 32), 0x8a4a22, { x, y: 30, z });
    for (let i = 0; i < 4; i++) b.glow(G.box(0.3, 3, 4), 0x52e0ff, { x: x + 14.2, y: 10 + i * 8, z: z - 6 });
    // grúa / brazo naranja
    b.add(G.box(100, 4, 5), 0xc0622a, { x: x + 34, y: 50, z: z - 30 });
    b.add(G.box(6, 50, 6), 0x9a4a20, { x: x - 10, y: 0, z: z - 30 });
    b.add(G.box(4, 6, 4), 0x333a3e, { x: x + 80, y: 44, z: z - 30 });
    // maquinaria azul
    [x, z] = P(742, 408);
    b.add(G.box(14, 16, 16), 0x3a8aa8, { x, y: 0, z });
    b.add(G.cyl(3, 3, 22, 10), 0x6aa8c0, { x: x + 2, y: 0, z: z + 14 });
    b.glow(G.box(8, 2, 0.3), 0x52e0ff, { x, y: 10, z: z + 8.2 });
    // marco rojo de los reactores
    [x, z] = P(774, 432);
    b.add(G.box(4, 18, 128), 0x7a1e1a, { x: x - 18, y: 0, z: z + 2 });
    b.add(G.box(4, 18, 128), 0x7a1e1a, { x: x + 18, y: 0, z: z + 2 });
    b.add(G.box(40, 4, 128), 0x5a1612, { x, y: 0, z: z + 2 });
    [[770, 396], [770, 431], [770, 468]].forEach(([px, py]) => {
      const [rx, rz] = P(px, py);
      b.add(G.cyl(14, 14, 14, 20), 0x3a2a26, { x: rx, y: 2, z: rz });
      b.add(G.torus(13, 1.6, 6, 24), 0xd0a040, { x: rx, y: 16, z: rz, rx: Math.PI / 2 });
      b.glow(new THREE.SphereGeometry(11.5, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), 0xffa020, { x: rx, y: 15.5, z: rz });
      b.glow(G.cyl(6, 6, 1, 14), 0xffe070, { x: rx, y: 25.6, z: rz });
    });
    // tuberías
    for (let i = 0; i < 3; i++) b.add(G.cyl(1.2, 1.2, 40, 8), 0x8a9aa0, { x: x - 30, y: 6 + i * 3, z: z - 20 + i * 4, rz: Math.PI / 2 });
    build(b, c);
    const light = new THREE.PointLight(0xff8a30, 500, 110, 1.8);
    const [lx, lz] = P(770, 432); light.position.set(byId.base.x + lx, byId.base.h + 40, byId.base.z + lz);
    group.add(light);
  }
  { // Fortín del altiplano
    const c = ctx(byId.fortin); const b = new Builder();
    const ST = 0x4a4a52;
    b.add(G.box(20, 16, 18), ST, { x: 0, y: 0, z: 0 });
    b.add(G.pyr(22, 8, 20), 0x2e2e36, { x: 0, y: 16, z: 0 });
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + 0.6;
      tower(b, { x: Math.cos(a) * 20, y: -1, z: Math.sin(a) * 18, r: 4, h: 14, wall: ST, roof: 0x2a2a32, rh: 6 });
    }
    for (let i = 0; i < 4; i++) {
      const a1 = i * Math.PI / 2 + 0.6, a2 = a1 + Math.PI / 2;
      wall(b, Math.cos(a1) * 20, Math.sin(a1) * 18, Math.cos(a2) * 20, Math.sin(a2) * 18, { y: -1, h: 7, t: 2.4, color: 0x5a5a62 });
    }
    rocks(b, { x: -8, y: 0, z: 14, r: 5, color: 0x5a6a80, n: 5, seed: 3 });
    rocks(b, { x: 12, y: 0, z: -10, r: 4, color: 0x5a6a80, n: 4, seed: 8 });
    const R = rng(12);
    for (let i = 0; i < 22; i++) {
      const a = R() * Math.PI * 2, d = 28 + R() * 12;
      const x = Math.cos(a) * d, z = Math.sin(a) * d * 0.85;
      b.add(jitterGeo(G.ico(3 + R() * 2, 1), 0.8, i), 0x8aa03a, { x, y: c.gr(x, z) + 1.5, z, sy: 0.7 });
    }
    build(b, c);
  }
  { // Templo escalonado de la selva
    const c = ctx(byId.templo_selva); const b = new Builder();
    const R = rng(4);
    for (let i = 0; i < 5; i++) {
      const s = 42 - i * 8;
      b.add(G.box(s, 5, s), i % 2 ? 0x8a8c80 : 0x7a7e70, { y: i * 5 - 1 });
      for (let k = 0; k < 6; k++) b.add(G.box(3 + R() * 4, 1.2, 3 + R() * 4), 0x4a6a2a, { x: (R() - 0.5) * s * 0.9, y: i * 5 + 4, z: (R() - 0.5) * s * 0.9 });
    }
    b.add(G.box(8, 12, 30), 0x6a6c62, { y: -1, z: 10, rx: -0.75 });
    b.add(G.box(10, 7, 10), 0x9a9c90, { y: 24 });
    b.add(G.pyr(12, 5), 0x6a6c62, { y: 31 });
    b.add(G.box(3.6, 4.4, 0.4), 0x101410, { y: 24, z: 5.1 });
    build(b, c);
  }
  { // Remolino (animado)
    const lm = byId.vortice; const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0xf4f8ff, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
    for (let k = 0; k < 3; k++) {
      const pts = [];
      for (let i = 0; i <= 60; i++) {
        const t = i / 60, a = t * Math.PI * 4 + k * 2.09;
        const r = 3 + t * 14;
        pts.push(new THREE.Vector3(Math.cos(a) * r, 0.6 + t * 4 + Math.sin(t * 9) * 0.3, Math.sin(a) * r));
      }
      g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.7, 5), mat));
    }
    g.position.set(lm.x, lm.h, lm.z);
    group.add(g);
    animated.push((t) => { g.rotation.y = -t * 1.8; g.scale.y = 1 + Math.sin(t * 2) * 0.15; });
  }
  { // Poblado carmesí
    const c = ctx(byId.aldea_roja); const b = new Builder();
    [[703, 590, 8], [753, 592, 9], [723, 607, 7], [703, 616, 7.5], [746, 625, 8], [728, 582, 6.5]].forEach(([px, py, r], i) => {
      const [x, z] = c.L(px, py);
      roundHut(b, { x, y: c.gr(x, z), z, r, h: 4, rh: r * 0.9, wall: 0x8a3a2a, roof: 0xb8402c, stripes: 0x6a1e16 });
      b.add(G.cyl(0.2, 0.2, 9, 4), 0x3a2a1a, { x: x + r + 1.5, y: c.gr(x, z), z });
      b.add(G.box(0.2, 3, 2.2), 0xc0302a, { x: x + r + 1.5, y: c.gr(x, z) + 6, z: z + 1.1 });
    });
    const [fx, fz] = c.L(727, 603); campfire(b, { x: fx, y: c.gr(fx, fz), z: fz });
    build(b, c);
  }
  { // Ruinas de la meseta
    const c = ctx(byId.meseta, byId.meseta.groundH); const b = new Builder();
    rocks(b, { x: 0, y: 0, z: 0, r: 9, color: 0x9a5a48, n: 5, seed: 21 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2, x = Math.cos(a) * 14, z = Math.sin(a) * 10;
      b.add(G.cyl(1.4, 1.6, 4 + (i * 37 % 5) * 1.6, 7), 0xb0a490, { x, y: c.gr(x, z) - 0.5, z });
    }
    b.add(G.box(20, 1.5, 3), 0xb0a490, { x: 4, y: c.gr(4, -8) + 7, z: -8, ry: 0.4 });
    build(b, c);
  }
  { // Aldea del pantano (palafitos)
    const lm = byId.pantano; const c = ctx(lm, 0); const b = new Builder();
    const R = rng(33);
    const spots = [[430, 885], [452, 905], [470, 880], [500, 900], [528, 885], [555, 905], [440, 935], [470, 950], [505, 940], [535, 950], [560, 935], [490, 965], [455, 970]];
    spots.forEach(([px, py], i) => {
      const [x, z] = c.L(px + (R() - 0.5) * 6, py + (R() - 0.5) * 6);
      const g = Math.max(0, c.gr(x, z));
      const y = g + 3;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.add(G.cyl(0.3, 0.3, y + 1.5, 4), 0x2a241c, { x: x + sx * 3.5, y: -1.5, z: z + sz * 3 });
      b.add(G.box(9, 0.5, 8), 0x4a3a28, { x, y, z });
      house(b, { x, y: y + 0.5, z, ry: R() * 0.8 - 0.4, w: 7, d: 6, h: 4, rh: 3.6, wall: 0x3a3a34, roof: 0x1e3a3e });
      if (i < spots.length - 1) {
        const [nx, nz] = c.L(spots[i + 1][0], spots[i + 1][1]);
        const len = Math.hypot(nx - x, nz - z);
        if (len < 40) b.add(G.box(1.6, 0.3, len), 0x4a3a28, { x: (x + nx) / 2, y: y - 0.1, z: (z + nz) / 2, ry: Math.atan2(nx - x, nz - z) });
      }
    });
    // tronco caído (puente)
    const [lx1, lz1] = c.L(488, 868), [lx2, lz2] = c.L(562, 870);
    b.add(G.cyl(2, 2.4, Math.hypot(lx2 - lx1, lz2 - lz1), 8), 0x2e2620, { x: (lx1 + lx2) / 2, y: 1.6, z: (lz1 + lz2) / 2, rz: Math.PI / 2, ry: -Math.atan2(lz2 - lz1, lx2 - lx1) });
    // juncos
    for (let i = 0; i < 160; i++) {
      const [x, z] = c.L(410 + R() * 180, 860 + R() * 120);
      if (c.gr(x, z) > 0.3) continue;
      b.add(G.cone(0.35, 3 + R() * 2.5, 4), 0x6a6a3a, { x, y: -0.5, z });
    }
    build(b, c);
  }
  { // Campos de cultivo, carromato y carreta
    const c = ctx(byId.granja); const b = new Builder();
    const ang = -0.42;
    const rows = 16;
    for (let i = 0; i < rows; i++) {
      const off = (i - rows / 2) * 3.6;
      b.add(G.box(108, 1.4, 1.6), i % 2 ? 0x5a8a30 : 0x4e7e2a, { x: -Math.sin(ang) * off, y: 0.1, z: Math.cos(ang) * off, ry: ang + Math.PI / 2 });
    }
    const corners = [[-56, -32], [56, -32], [56, 32], [-56, 32], [-56, -32]].map(([x, z]) => [x * Math.cos(ang) + z * Math.sin(ang), -x * Math.sin(ang) + z * Math.cos(ang)]);
    fence(b, corners, c.gr, {});
    build(b, c);
    const c2 = ctx(byId.carromato); const b2 = new Builder();
    b2.add(G.box(10, 5, 7), 0xd8c8b0, { y: 1.4 }); b2.add(G.gable(11.5, 4, 8), 0xb83a3a, { y: 6.4 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b2.add(G.cyl(1.4, 1.4, 0.4, 10), 0x3a2a1a, { x: sx * 3.5, y: 1.4, z: sz * 3.6, rx: Math.PI / 2 });
    b2.add(G.box(5, 0.4, 0.4), 0x6a4a2a, { x: -7, y: 1.6, z: 0 });
    b2.add(G.sphere(1, 7, 5), 0x8a5a3a, { x: -11, y: 3.4, sx: 1.4, sy: 1.2, sz: 3 });
    build(b2, c2);
    const c3 = ctx(byId.rebano); const b3 = new Builder();
    wagon(b3, { x: 0, y: 0, z: 0, ry: 1.2, cover: 0xf0ece0 });
    [[8, 3], [10, -3], [6, 7], [12, 1]].forEach(([x, z], i) => sheep(b3, { x, y: c3.gr(x, z), z, ry: i }));
    build(b3, c3);
  }

  // =========================================================== SUR
  { // Choza de la sabana (empalizada en rombo)
    const c = ctx(byId.choza); const b = new Builder();
    const r = 30;
    const pts = [[0, -r], [r, 0], [0, r], [-r, 0], [0, -r]];
    palisade(b, pts, c.gr, { h: 6, spacing: 1.5, color: 0x3e342c });
    roundHut(b, { x: 0, y: 0, z: 0, r: 8, h: 5, rh: 8, wall: 0xe0d6c0, roof: 0xd8ccb0 });
    b.add(G.box(7, 4, 6), 0x6a645a, { x: -14, y: 0, z: 2 }); b.add(G.gable(8, 3, 7), 0x5a544a, { x: -14, y: 4, z: 2 });
    b.add(G.pyr(7, 5), 0xf0ece0, { x: 10, y: 0, z: -12 });
    b.add(G.cyl(0.3, 0.3, 12, 5), 0x3a2a1a, { x: 4, y: 0, z: 14 });
    b.glow(G.cone(0.8, 1.6, 6), 0xff9a30, { x: 4, y: 12, z: 14 });
    build(b, c);
  }
  { // Campamento del cañón
    const c = ctx(byId.campamento); const b = new Builder();
    [[1070, 1076, 0xe8e4d6], [1100, 1072, 0x9ab08a], [1121, 1086, 0xb8402c], [1137, 1097, 0xe8e4d6], [1082, 1100, 0x9ab08a]].forEach(([px, py, col]) => {
      const [x, z] = c.L(px, py);
      b.add(G.gable(8, 5, 10), col, { x, y: c.gr(x, z), z, ry: 0.4 });
    });
    const [fx, fz] = c.L(1102, 1092); campfire(b, { x: fx, y: c.gr(fx, fz), z: fz });
    b.add(G.box(10, 3, 6), 0x7a5232, { x: fx - 16, y: c.gr(fx - 16, fz + 8), z: fz + 8 });
    build(b, c);
  }
  { // Oasis con templo
    const lm = byId.oasis; const c = ctx(lm, Math.max(1.5, heightAt(1130 - W2, 1277 - D2))); const b = new Builder();
    const [tx, tz] = c.L(1130, 1277);
    const SAND = 0xd8b07a;
    b.add(G.box(38, 6, 28), SAND, { x: tx, y: -1, z: tz });
    b.add(G.box(28, 6, 20), 0xc89a62, { x: tx, y: 5, z: tz });
    b.add(G.box(18, 6, 12), SAND, { x: tx, y: 11, z: tz });
    b.add(G.box(16, 0.8, 10), 0x4a8a3a, { x: tx, y: 17, z: tz });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.add(G.cyl(0.9, 0.9, 7, 6), 0xe8d0a0, { x: tx + sx * 12, y: 5, z: tz + sz * 8 });
    b.add(G.box(4, 4, 0.4), 0x2a1a10, { x: tx, y: 11, z: tz + 6.1 });
    b.add(G.box(10, 7, 14), 0xc89a62, { x: tx, y: -1, z: tz + 19, rx: -0.45 });
    // casas alrededor del oasis
    const R = rng(9);
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2 + R() * 0.1;
      const x = tx + Math.cos(a) * (80 + R() * 6), z = tz + 8 + Math.sin(a) * (54 + R() * 5);
      const y = c.gr(x, z);
      if (y < 0.2) continue;
      flatHouse(b, { x, y, z, ry: -a + Math.PI / 2, w: 9 + R() * 3, d: 7 + R() * 2, h: 4 + R() * 2, wall: [0xb8825a, 0xa86e4a, 0xc89a6a][i % 3], top: 0x8a4a32 });
    }
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + 0.2;
      const x = tx + Math.cos(a) * 66, z = tz + 8 + Math.sin(a) * 42;
      const y = c.gr(x, z);
      if (y < 0.2) continue;
      palm(b, { x, y, z, h: 10 + R() * 4 });
    }
    for (const [x, z] of [[tx - 15, tz - 10], [tx + 15, tz - 10], [tx - 16, tz + 10]]) palm(b, { x, y: c.gr(x, z), z, h: 9 });
    build(b, c);
  }
  { // Gran pirámide
    const c = ctx(byId.piramide); const b = new Builder();
    const H = 40, S = 50;
    b.add(G.pyr(S, H * 0.84), 0xd4b07a, { y: -1 });
    b.add(G.pyr(S * 0.16, H * 0.16), 0xffd24a, { y: H * 0.84 - 1 });
    b.glow(G.pyr(S * 0.12, H * 0.13), 0xffe88a, { y: H * 0.86 - 1 });
    // escalones decorativos
    for (let i = 1; i < 8; i++) {
      const f = 1 - i / 8;
      b.add(G.box(S * f * 1.0, 0.4, S * f * 1.0), 0xc09a68, { y: -1 + H * 0.84 * (i / 8) });
    }
    b.add(G.box(5, 6, 3), 0x3a2a1a, { y: -1, z: S / 2 - 1 });
    [[-34, -26], [34, -26], [-34, 26], [34, 26], [-12, 34], [12, 34]].forEach(([x, z]) => {
      const y = c.gr(x, z);
      b.add(G.box(2.6, 12, 2.6), 0x8a8478, { x, y, z });
      b.add(G.pyr(2.8, 2.6), 0xd4b07a, { x, y: y + 12, z });
    });
    build(b, c);
  }
  { // Mercado de la costa
    const c = ctx(byId.mercado); const b = new Builder();
    const R = rng(77);
    const aw = [0xc0402c, 0xe0a030, 0x3a7ab0, 0xe8e0d0];
    let n = 0;
    for (let i = 0; i < 80 && n < 30; i++) {
      const [x, z] = c.L(800 + R() * 92, 1348 + R() * 76);
      if (c.gr(x, z) < -0.4 || heightAt(byId.mercado.x + x, byId.mercado.z + z) < 0.6) continue;
      flatHouse(b, { x, y: c.gr(x, z), z, ry: (R() - 0.5) * 0.4, w: 7 + R() * 3, d: 7 + R() * 3, h: 4 + R() * 3, wall: [0xa07a5a, 0x8a6a50, 0xb8906a][n % 3], top: 0x7a3a2a, awning: aw[n % 4] });
      n++;
    }
    tower(b, { x: 0, y: 0, z: 0, r: 3.5, h: 18, wall: 0x9a7a5a, roof: 0x8a3a2a, rh: 6 });
    build(b, c);
  }
  { // Caravana
    const c = ctx(byId.carretas); const b = new Builder();
    let [x, z] = c.L(1035, 1401); wagon(b, { x, y: c.gr(x, z), z, ry: 1.4, s: 1.3, cover: 0xb89a6a, body: 0x6a4a2a });
    [x, z] = c.L(1041, 1440); wagon(b, { x, y: c.gr(x, z), z, ry: 1.2, s: 1.3, cover: 0x9a7a5a, body: 0x5a3a22 });
    for (let i = 0; i < 4; i++) b.add(G.cyl(1.1, 1.1, 2.4, 8), 0x7a5232, { x: x + 8 + i * 2.5, y: c.gr(x + 8, z), z: z - 6 });
    build(b, c);
  }

  // =========================================================== ESTE
  { // Templo de los cerezos
    const c = ctx(byId.templo_cerezo); const b = new Builder();
    const P = (px, py) => c.L(px, py);
    // templo principal de madera con tejados superpuestos
    let [x, z] = P(1402, 655);
    b.add(G.box(32, 3, 24), 0x8a7a68, { x, y: -1, z });
    b.add(G.box(26, 9, 18), 0x6a3a22, { x, y: 2, z });
    b.add(G.pyr(36, 7, 28), 0x4a2a1c, { x, y: 10.5, z });
    b.add(G.box(16, 4, 11), 0x6a3a22, { x, y: 14, z });
    b.add(G.pyr(24, 6, 18), 0x4a2a1c, { x, y: 17.5, z });
    for (let i = -2; i <= 2; i++) b.add(G.cyl(0.6, 0.6, 9, 6), 0xa83020, { x: x + i * 6, y: 2, z: z + 9.4 });
    for (let i = 0; i < 4; i++) b.window(G.box(2, 2, 0.2), 0xffc070, { x: x - 9 + i * 6, y: 5, z: z + 9.1 });
    // pagoda roja de tres pisos
    [x, z] = P(1434, 612);
    for (let i = 0; i < 4; i++) {
      const s = 14 - i * 2.4;
      b.add(G.box(s * 0.7, 5, s * 0.7), 0xb8342a, { x, y: i * 7, z });
      b.add(G.pyr(s * 1.25, 2.6), 0x3a2a2a, { x, y: i * 7 + 5, z });
    }
    b.add(G.cyl(0.3, 0.5, 6, 6), 0xd0a040, { x, y: 30.6, z });
    // edificio de tejado azul
    [x, z] = P(1394, 630);
    house(b, { x, y: c.gr(x, z), z, w: 14, d: 10, h: 6, rh: 6, wall: 0xd8ccb4, roof: 0x3a4a8a });
    // casas de tejado rojo
    [[1350, 625, 0.1], [1378, 662, -0.1], [1360, 640, 0.3]].forEach(([px, py, ry]) => {
      const [hx, hz] = P(px, py); house(b, { x: hx, y: c.gr(hx, hz), z: hz, ry, w: 12, d: 8, h: 5, rh: 4.5, wall: 0xd8ccb4, roof: 0x9a2a26 });
    });
    // torii
    [x, z] = P(1338, 652);
    for (const sx of [-1, 1]) b.add(G.cyl(0.7, 0.8, 11, 8), 0xc8302a, { x: x + sx * 5, y: c.gr(x, z), z, });
    b.add(G.box(14, 1.2, 1.4), 0x2a1a1a, { x, y: c.gr(x, z) + 11, z });
    b.add(G.box(12, 0.8, 1), 0xc8302a, { x, y: c.gr(x, z) + 9, z });
    // farolillos
    for (let i = 0; i < 6; i++) {
      const [lx, lz] = P(1352 + i * 9, 646 + (i % 2) * 3);
      b.add(G.box(0.8, 3, 0.8), 0x8a8478, { x: lx, y: c.gr(lx, lz), z: lz });
      b.window(G.box(1.4, 1.4, 1.4), 0xffb050, { x: lx, y: c.gr(lx, lz) + 3, z: lz });
    }
    build(b, c);
  }
  { // Cascada escondida (rocas + agua animada)
    const lm = byId.cascada; const c = ctx(lm, 0); const b = new Builder();
    const top = Math.max(8, lm.groundH + 4);
    for (let i = 0; i < 9; i++) {
      const a = (i / 8) * Math.PI;
      const x = Math.cos(a) * 18, z = -Math.sin(a) * 9 - 4;
      b.add(jitterGeo(G.dodeca(7), 2.5, 60 + i), 0x6a6258, { x, y: top - 6, z, sy: 1.4 });
    }
    b.add(jitterGeo(G.box(40, 8, 12), 1.5, 3), 0x5a544a, { x: 0, y: top - 2, z: -10 });
    rocks(b, { x: 0, y: -1, z: 10, r: 6, color: 0x7a7468, n: 5, seed: 41 });
    build(b, c);
    const fallMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform float uTime; varying vec2 vUv;
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.9,78.2))) * 43758.5); }
        void main(){
          float s = h(vec2(floor(vUv.x * 24.0), 0.0));
          float streak = fract(vUv.y * 3.0 + uTime * (1.4 + s) + s * 7.0);
          float a = 0.55 + 0.45 * smoothstep(0.2, 0.9, streak);
          float edge = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
          gl_FragColor = vec4(mix(vec3(0.75, 0.9, 1.0), vec3(1.0), streak), a * edge * 0.92);
        }`,
    });
    const fall = new THREE.Mesh(new THREE.PlaneGeometry(14, top + 1, 1, 8), fallMat);
    fall.position.set(lm.x, (top + 1) / 2 - 1, lm.z + 3);
    group.add(fall);
    const foam = new THREE.Mesh(new THREE.CircleGeometry(10, 20), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false }));
    foam.rotation.x = -Math.PI / 2; foam.position.set(lm.x, 0.25, lm.z + 9);
    group.add(foam);
    animated.push((t) => { fallMat.uniforms.uTime.value = t; foam.scale.setScalar(1 + Math.sin(t * 5) * 0.06); });
  }
  { // Casa de la pradera
    const c = ctx(byId.casita); const b = new Builder();
    house(b, { x: 0, y: 0, z: 0, ry: 0.3, w: 11, d: 8, h: 5, rh: 4.5, wall: 0xe8dcc4, roof: 0xb8402c, chimney: true });
    fence(b, [[-12, -10], [12, -10], [12, 10], [-12, 10], [-12, -10]], c.gr, {});
    build(b, c);
  }
  { // Faro con haz giratorio
    const lm = byId.faro; const c = ctx(lm, lm.groundH); const b = new Builder();
    for (let i = 0; i < 6; i++) b.add(G.cyl(3.6 - i * 0.3, 3.9 - i * 0.3, 4.4, 12), i % 2 ? 0xc0302a : 0xf2efe8, { y: i * 4.4 });
    b.add(G.cyl(3.4, 3.4, 1, 12), 0x3a3a3a, { y: 26.4 });
    b.glow(G.cyl(2.2, 2.2, 3.6, 10), 0xfff2b0, { y: 27.4 });
    b.add(G.cone(2.8, 3, 10), 0xc0302a, { y: 31 });
    rocks(b, { x: 0, y: -2, z: 0, r: 6, color: 0x6a6a64, n: 5, seed: 17 });
    build(b, c);
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xfff4c0, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const beamGeo = new THREE.ConeGeometry(14, 160, 16, 1, true).translate(0, -80, 0).rotateZ(Math.PI / 2);
    const beam = new THREE.Group();
    const m1 = new THREE.Mesh(beamGeo, beamMat), m2 = new THREE.Mesh(beamGeo, beamMat);
    m2.rotation.y = Math.PI;
    beam.add(m1, m2);
    beam.position.set(lm.x, c.base + 29, lm.z);
    group.add(beam);
    const lamp = new THREE.PointLight(0xfff0c0, 0, 120, 1.5);
    lamp.position.copy(beam.position);
    group.add(lamp);
    animated.push((t, night) => { beam.rotation.y = t * 0.9; beamMat.opacity = 0.03 + night * 0.22; lamp.intensity = night * 900; beam.visible = night > 0.02; });
  }
  { // Puerto Norte
    const c = ctx(byId.puerto_norte); const b = new Builder();
    const R = rng(101);
    let n = 0;
    for (let i = 0; i < 140 && n < 28; i++) {
      const [x, z] = c.L(1848 + R() * 125, 792 + R() * 92);
      const g = c.gr(x, z);
      if (heightAt(byId.puerto_norte.x + x, byId.puerto_norte.z + z) < 1.0 || g < -2) continue;
      let ok = true;
      for (let k = 0; k < (b._spots || []).length; k++) { const s = b._spots[k]; if (Math.hypot(s[0] - x, s[1] - z) < 12) { ok = false; break; } }
      if (!ok) continue;
      (b._spots = b._spots || []).push([x, z]);
      house(b, { x, y: g, z, ry: (R() - 0.5) * 0.5 + (R() < 0.5 ? 0 : Math.PI / 2), w: 10 + R() * 3, d: 8 + R() * 2, h: 6 + R() * 3, rh: 5, wall: 0x6a6670, roof: [0x2a3150, 0x232a44, 0x343a5a][n % 3], chimney: R() < 0.5 });
      n++;
    }
    [[1840, 878, 0.5], [1856, 890, 0.3], [1982, 852, 2.6], [1897, 921, 1.2], [1990, 944, 3.0], [1960, 875, 2.2]].forEach(([px, py, ry]) => {
      const [x, z] = c.L(px, py); ship(b, { x, y: -c.base - 0.6, z, ry, s: 1.45 });
    });
    // puente de piedra hacia Puerto Sur
    const [x1, z1] = c.L(1920, 893), [x2, z2] = c.L(1950, 938);
    const len = Math.hypot(x2 - x1, z2 - z1), a = Math.atan2(x2 - x1, z2 - z1);
    b.add(G.box(6, 1.6, len + 6), 0x8a8a8a, { x: (x1 + x2) / 2, y: -c.base + 3, z: (z1 + z2) / 2, ry: a });
    for (let i = 0; i <= 3; i++) {
      const f = i / 3;
      b.add(G.box(4, 4.5, 3), 0x7a7a7a, { x: x1 + (x2 - x1) * f, y: -c.base - 1.5, z: z1 + (z2 - z1) * f, ry: a });
    }
    // muelles
    [[1858, 870, 0.8], [1972, 842, -0.9]].forEach(([px, py, ry]) => {
      const [x, z] = c.L(px, py); b.add(G.box(3.4, 0.6, 18), 0x6a4a2c, { x, y: -c.base + 1.2, z, ry });
    });
    build(b, c);
  }
  { // Puerto Sur
    const c = ctx(byId.puerto_sur); const b = new Builder();
    const R = rng(202);
    const spots = [];
    for (let i = 0; i < 160 && spots.length < 28; i++) {
      const [x, z] = c.L(1852 + R() * 135, 944 + R() * 94);
      if (heightAt(byId.puerto_sur.x + x, byId.puerto_sur.z + z) < 1.0) continue;
      if (spots.some((s) => Math.hypot(s[0] - x, s[1] - z) < 12)) continue;
      spots.push([x, z]);
      house(b, { x, y: c.gr(x, z), z, ry: (R() - 0.5) * 0.5, w: 10 + R() * 3, d: 8 + R() * 2, h: 6 + R() * 2, rh: 5, wall: [0xc8b8a0, 0xb0a08a, 0x9a8a78][spots.length % 3], roof: [0x8a3a2a, 0x2a3150, 0x7a4a2a, 0x9a4030][spots.length % 4], chimney: R() < 0.4 });
    }
    build(b, c);
  }
  { // Aldea de la granja
    const c = ctx(byId.aldea_granja); const b = new Builder();
    const P = (px, py) => c.L(px, py);
    let [x, z] = P(1312, 946);
    b.add(G.box(34, 9, 14), 0xb88a5a, { x, y: 0, z, ry: 0.25 });
    b.add(G.gable(16, 7, 36), 0x9a2a22, { x, y: 9, z, ry: 0.25 + Math.PI / 2 });
    // mansión con torre de tejado azul
    [x, z] = P(1366, 938);
    house(b, { x, y: 0, z, w: 16, d: 12, h: 9, rh: 6, wall: 0xd8ccb4, roof: 0x34407a });
    tower(b, { x: x + 6, y: 0, z: z + 4, r: 4, h: 16, wall: 0xd8ccb4, roof: 0x2a3470, rh: 10 });
    [[1332, 966, 0.1], [1376, 971, -0.2], [1403, 946, 0.3], [1347, 986, 0], [1388, 1013, 0.2], [1408, 1026, -0.1]].forEach(([px, py, ry]) => {
      const [hx, hz] = P(px, py); house(b, { x: hx, y: c.gr(hx, hz), z: hz, ry, w: 11, d: 8, h: 6, rh: 5, wall: 0xcbb89a, roof: 0x7a4a2a, chimney: true });
    });
    [x, z] = P(1418, 976);
    b.add(G.box(30, 5, 7), 0x8a6a48, { x, y: 0, z, ry: -0.35 }); b.add(G.gable(8, 3, 31), 0x6a4a2c, { x, y: 5, z, ry: -0.35 + Math.PI / 2 });
    // depósito de agua rojo
    [x, z] = P(1407, 1004);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.add(G.cyl(0.4, 0.4, 10, 4), 0x5a3a22, { x: x + sx * 2.4, y: c.gr(x, z), z: z + sz * 2.4 });
    b.add(G.cyl(3.4, 3.4, 5, 10), 0xb83a2a, { x, y: c.gr(x, z) + 10, z }); b.add(G.cone(3.8, 2.6, 10), 0x6a2a1a, { x, y: c.gr(x, z) + 15, z });
    // viñedo (hileras) y trigal
    for (let i = 0; i < 12; i++) {
      const [vx, vz] = P(1250 + i * 7.5, 1000);
      b.add(G.box(1.4, 2.2, 52), 0x3e6e2a, { x: vx, y: c.gr(vx, vz), z: vz, ry: 0.55 });
    }
    [x, z] = P(1356, 1050);
    for (let i = 0; i < 11; i++) {
      const off = (i - 5) * 4.2;
      const gold = [0xd8b44a, 0xc8a03a, 0xe0c060][i % 3];
      b.add(G.box(76, 1.5, 3.4), gold, { x: x - Math.sin(0.1) * off, y: c.gr(x, z + off) - 0.5, z: z + Math.cos(0.1) * off, ry: 0.1 });
    }
    fence(b, [P(1240, 960), P(1300, 1040), P(1312, 1078), P(1400, 1082), P(1440, 1040)], c.gr, {});
    build(b, c);
  }
  { // Aldehuela del bosque
    const c = ctx(byId.aldea_bosque); const b = new Builder();
    [[1680, 962, 0.2], [1700, 954, -0.1], [1726, 966, 0.1], [1702, 986, 0.3]].forEach(([px, py, ry], i) => {
      const [x, z] = c.L(px, py);
      house(b, { x, y: c.gr(x, z), z, ry, w: 10, d: 8, h: 5, rh: 4.5, wall: 0xcbb89a, roof: i === 2 ? 0x3a4a7a : 0xa04a2a, chimney: true });
    });
    const [tx, tz] = c.L(1712, 978);
    b.add(G.pyr(7, 5), 0xe8e8e8, { x: tx, y: c.gr(tx, tz), z: tz });
    build(b, c);
  }

  // =========================================================== PORTAL
  { // Isla nevada / de nubes dentro del portal
    const [x0, z0] = [1031 - W2, 721 - D2];
    const b = new Builder(); const R = rng(55);
    for (let i = 0; i < 14; i++) {
      const a = R() * Math.PI * 2, d = R() * 15;
      const x = Math.cos(a) * d * 1.2, z = Math.sin(a) * d * 0.8;
      b.add(jitterGeo(G.ico(4 + R() * 4, 1), 1, i), i % 3 ? 0xf6f8fc : 0xe4eaf2, { x, y: heightAt(x0 + x, z0 + z) + 1 + R() * 3, z, sy: 0.7 });
    }
    const g = b.build(mats); g.position.set(x0, 0, z0); group.add(g);
  }
  const portal = createPortal();
  group.add(portal.group);
  animated.push((t) => portal.update(t));

  return {
    group,
    update(t, dt, camera) { for (const f of animated) f(t, this._night || 0, camera); },
    setNight(n) {
      this._night = n;
      mats.night.color.setScalar(0.28 + n * 0.9);
    },
  };
}

// Anillo de energía azul que rodea las cinco islas del mar interior
function createPortal() {
  const p = world.meta.portal;
  const g = new THREE.Group();
  g.position.set(p.x, 0, p.z);
  const ringMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform float uTime; varying vec2 vUv;
      void main(){
        float flow = 0.5 + 0.5 * sin(vUv.x * 120.0 - uTime * 6.0);
        float flow2 = 0.5 + 0.5 * sin(vUv.x * 37.0 + uTime * 3.0);
        float core = smoothstep(0.5, 0.0, abs(vUv.y - 0.5));
        vec3 col = mix(vec3(0.1, 0.45, 1.0), vec3(0.85, 0.95, 1.0), core * (0.5 + 0.5 * flow));
        gl_FragColor = vec4(col * (1.2 + flow2 * 0.6), core * (0.75 + 0.25 * flow));
      }`,
  });
  // Cinta vertical (pared baja de energía) + toro brillante
  const wallGeo = new THREE.CylinderGeometry(p.r, p.r, 7, 160, 1, true).translate(0, 3, 0);
  const wallM = new THREE.Mesh(wallGeo, ringMat);
  g.add(wallM);
  const torusMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 0.85, 1.6), toneMapped: false });
  const torus = new THREE.Mesh(new THREE.TorusGeometry(p.r, 1.2, 8, 180), torusMat);
  torus.rotation.x = Math.PI / 2; torus.position.y = 1.0;
  g.add(torus);
  // halo en el agua
  const haloMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uR: { value: p.r } },
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform float uTime; uniform float uR; varying vec2 vP;
      void main(){
        float d = length(vP);
        float ring = exp(-pow((d - uR) / 7.0, 2.0));
        float inner = smoothstep(uR, uR - 30.0, d) * 0.08 * (0.6 + 0.4 * sin(d * 0.25 - uTime * 2.0));
        gl_FragColor = vec4(vec3(0.2, 0.55, 1.0) * (ring * 0.9 + inner), ring * 0.7 + inner);
      }`,
  });
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(p.r * 2.6, p.r * 2.6), haloMat);
  halo.rotation.x = -Math.PI / 2; halo.position.y = 0.3;
  g.add(halo);
  // chispas que suben
  const N = 400;
  const pos = new Float32Array(N * 3), seed = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const a = Math.random() * Math.PI * 2;
    pos[i * 3] = Math.cos(a) * p.r; pos[i * 3 + 1] = Math.random() * 40; pos[i * 3 + 2] = Math.sin(a) * p.r;
    seed[i] = Math.random();
  }
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  pg.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const sparkMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `attribute float aSeed; uniform float uTime; varying float vA;
      void main(){ vec3 p = position; float t = fract(aSeed + uTime * (0.08 + aSeed * 0.06));
        p.y = t * 45.0; vA = (1.0 - t) * smoothstep(0.0, 0.1, t);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_PointSize = (2.0 + aSeed * 3.0) * 300.0 / -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(0.6, 0.85, 1.0, vA * (1.0 - d * 2.0)); }`,
  });
  g.add(new THREE.Points(pg, sparkMat));
  const light = new THREE.PointLight(0x5ab0ff, 1800, 260, 1.4);
  light.position.y = 20;
  g.add(light);
  return {
    group: g,
    update(t) {
      ringMat.uniforms.uTime.value = t; haloMat.uniforms.uTime.value = t; sparkMat.uniforms.uTime.value = t;
      torusMat.color.setRGB(0.5 + 0.1 * Math.sin(t * 2), 0.85, 1.5 + 0.3 * Math.sin(t * 3));
    },
  };
}
