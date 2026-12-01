// Carga de datos del mundo y consultas de altura / región.
import * as THREE from 'three';

export const world = {
  meta: null,
  W: 2000, D: 1500, hw: 1000, hh: 750,
  heights: null,      // Float32Array hw*hh
  regions: null,      // Uint8Array hw*hh
  mapTex: null, emissiveTex: null, minimapImg: null,
  treesBuf: null,
};

function loadImage(url) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => rej(new Error('No se pudo cargar ' + url));
    img.src = url;
  });
}

async function fetchBuf(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error('No se pudo cargar ' + url);
  return r.arrayBuffer();
}

export async function loadWorld(progress = () => {}) {
  const steps = 6; let done = 0;
  const tick = (label) => progress(++done / steps, label);

  const meta = await (await fetch('data/meta.json')).json();
  world.meta = meta; world.W = meta.width; world.D = meta.depth; world.hw = meta.hw; world.hh = meta.hh;
  tick('Datos del mapa');

  const [hbuf, regImg, mapImg, emImg, miniImg, tbuf] = await Promise.all([
    fetchBuf('data/height.bin').then((b) => { tick('Relieve'); return b; }),
    loadImage('data/regions.png'),
    loadImage('assets/map.jpg').then((i) => { tick('Textura del mapa'); return i; }),
    loadImage('assets/emissive.png'),
    loadImage('assets/minimap.jpg'),
    fetchBuf('data/trees.bin').then((b) => { tick('Vegetación'); return b; }),
  ]);

  const q = new Uint16Array(hbuf);
  const h = new Float32Array(q.length);
  const k = (meta.hmax - meta.hmin) / 65535;
  for (let i = 0; i < q.length; i++) h[i] = meta.hmin + q[i] * k;
  world.heights = h;

  const c = document.createElement('canvas');
  c.width = regImg.width; c.height = regImg.height;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(regImg, 0, 0);
  const px = ctx.getImageData(0, 0, c.width, c.height).data;
  const reg = new Uint8Array(c.width * c.height);
  for (let i = 0; i < reg.length; i++) reg[i] = px[i * 4];
  world.regions = reg;

  world.mapTex = new THREE.Texture(mapImg);
  world.mapTex.colorSpace = THREE.SRGBColorSpace;
  world.mapTex.needsUpdate = true;
  world.emissiveTex = new THREE.Texture(emImg);
  world.emissiveTex.colorSpace = THREE.SRGBColorSpace;
  world.emissiveTex.needsUpdate = true;
  world.minimapImg = miniImg;
  world.treesBuf = tbuf;
  tick('Listo');
  return world;
}

// Coordenadas de mundo -> índice continuo del heightmap. La muestra (i, j) está en el píxel (2i, 2j),
// es decir, en x = 2i - W/2, z = 2j - D/2.
export function heightAt(x, z) {
  const { hw, hh, heights } = world;
  let fx = (x + world.W / 2) / 2, fz = (z + world.D / 2) / 2;
  if (fx < 0 || fz < 0 || fx > hw - 1 || fz > hh - 1) return -34;
  const x0 = Math.min(hw - 2, Math.floor(fx)), z0 = Math.min(hh - 2, Math.floor(fz));
  const tx = fx - x0, tz = fz - z0;
  const i = z0 * hw + x0;
  const a = heights[i] * (1 - tx) + heights[i + 1] * tx;
  const b = heights[i + hw] * (1 - tx) + heights[i + hw + 1] * tx;
  return a * (1 - tz) + b * tz;
}

export function regionAt(x, z) {
  const fx = Math.round((x + world.W / 2) / 2), fz = Math.round((z + world.D / 2) / 2);
  if (fx < 0 || fz < 0 || fx >= world.hw || fz >= world.hh) return 0;
  return world.regions[fz * world.hw + fx];
}

export function regionName(id) {
  const r = world.meta.regions[id];
  return r ? r.name : '';
}

// Convierte píxel de la imagen original a mundo.
export const px2w = (px, py) => [px - world.W / 2, py - world.D / 2];
